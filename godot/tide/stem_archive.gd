extends RefCounted
## Reader for the exact ZIP32 STORE dialect written by stems.js.
## No extraction, decompression, resource loading or paths from the archive.
const NAMES=["qin.wav","dizi.wav","strings.wav","drums.wav"]
const INVALID="分轨包损坏或格式不符，请从工坊重新导出原始 ZIP"
const LIMIT=32*1024*1024

static func crc_table()->PackedInt64Array:
	var table:=PackedInt64Array()
	for i in 256:
		var c:int=i
		for j in 8:c=(c>>1)^(0xedb88320 if c&1 else 0)
		table.append(c)
	return table

static func crc(data:PackedByteArray,table:PackedInt64Array)->int:
	var c:=0xffffffff
	for b:int in data:c=(c>>8)^table[(c^b)&255]
	return c^0xffffffff

static func unpack(path:String)->Dictionary:
	var f:=FileAccess.open(path,FileAccess.READ)
	if not f:return {"error":"无法读取这个文件，请检查位置和权限"}
	var length:=f.get_length()
	if length>LIMIT:return {"error":"文件超过 32 MiB，请选择工坊导出的单曲分轨 ZIP"}
	if length<22:return {"error":INVALID}
	var a:=f.get_buffer(length)
	f.close()
	if a.size()!=length:return {"error":INVALID}
	var end:=length-22
	if a.decode_u32(end)!=0x06054b50 or a.decode_u32(end+4)!=0 or a.decode_u16(end+20)!=0:return {"error":INVALID}
	var count:=a.decode_u16(end+10)
	var directory:=a.decode_u32(end+16)
	if count not in [5,6] or count!=a.decode_u16(end+8) or directory+a.decode_u32(end+12)!=end:return {"error":INVALID}
	var central:=directory
	var local:=0
	var files:={}
	var table:=crc_table()
	for i in count:
		if central+46>end or local+30>directory:return {"error":INVALID}
		if a.decode_u32(central)!=0x02014b50 or a.decode_u32(local)!=0x04034b50 or a.decode_u32(central+42)!=local:return {"error":INVALID}
		if a.slice(central+6,central+32)!=a.slice(local+4,local+30):return {"error":INVALID}
		if a.decode_u16(local+6) not in [0,2048] or a.decode_u16(local+8)!=0:return {"error":"请使用工坊直接导出的 ZIP，不要二次压缩或加密"}
		if a.decode_u16(local+28)!=0 or a.decode_u32(central+32)!=0:return {"error":INVALID}
		var n:=a.decode_u16(local+26)
		var size:=a.decode_u32(local+22)
		var start:=local+30+n
		if n>16 or central+46+n>end or size!=a.decode_u32(local+18) or start+size>directory:return {"error":INVALID}
		var raw:=a.slice(local+30,start)
		if raw!=a.slice(central+46,central+46+n):return {"error":INVALID}
		var name:=raw.get_string_from_ascii()
		if name.to_ascii_buffer()!=raw or files.has(name) or (name not in NAMES and name not in ["score.json","score.mid"]):return {"error":INVALID}
		if size>(7200000 if name in NAMES else 262144):return {"error":INVALID}
		var data:=a.slice(start,start+size)
		if crc(data,table)!=a.decode_u32(local+14):return {"error":"文件校验失败，请重新导出或复制分轨包"}
		files[name]=data
		local=start+size
		central+=46+n
	if local!=directory or central!=end or not files.has_all(NAMES+["score.json"]):return {"error":INVALID}
	return decode(files)

static func decode(files:Dictionary)->Dictionary:
	var json:=JSON.new()
	var text:String=files["score.json"].get_string_from_utf8()
	if text.to_utf8_buffer()!=files["score.json"] or json.parse(text)!=OK:return {"error":"分轨包里的曲谱无法读取"}
	var root=json.data
	if not root is Dictionary or root.get("format")!="Tidepress/1" or not root.get("score") is Dictionary:return {"error":"需要潮刻工坊的单曲分轨包"}
	var s:Dictionary=root.score
	var bpm=s.get("bpm")
	var title=s.get("title")
	if not title is String or title.strip_edges().is_empty() or title.length()>96:return {"error":"曲谱缺少有效曲名"}
	if typeof(bpm) not in [TYPE_FLOAT,TYPE_INT] or not is_finite(bpm) or bpm<48 or bpm>144 or bpm!=floor(bpm):return {"error":"曲谱速度应为 48 到 144 BPM 的整数"}
	var frames:=roundi(44100.0*1920/bpm)
	var pcm:Array[PackedByteArray]=[]
	for name in NAMES:
		var wav:PackedByteArray=files[name]
		if wav.size()!=44+frames*4:return {"error":"四轨必须等长，并与曲谱的 32 拍时长一致"}
		if wav.slice(0,4)!="RIFF".to_ascii_buffer() or wav.slice(8,16)!="WAVEfmt ".to_ascii_buffer() or wav.slice(36,40)!="data".to_ascii_buffer():return {"error":INVALID}
		if wav.decode_u32(4)!=wav.size()-8 or wav.decode_u32(40)!=frames*4 or wav.decode_u32(16)!=16:return {"error":INVALID}
		if wav.slice(20,36).hex_encode()!="0100020044ac000010b1020004001000":return {"error":"仅支持工坊的 44.1 kHz 双声道 PCM16 分轨"}
		pcm.append(wav.slice(44))
	return {"pcm":pcm,"title":title.strip_escapes().strip_edges(),"bpm":int(bpm)}
