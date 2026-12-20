extends Control

const PAPER = Color("f5ecd8")
const INK = Color("143942")
const RED = Color("ba4026")
var walk=preload("walk/walk.gd").new()
var back:=Button.new()
var elapsed := 0.0
var day := HSlider.new()
var shore := HSlider.new()
var toggle := Button.new()
var font := SystemFont.new()
const Archive=preload("tide/stem_archive.gd")
var worker:Thread
var chooser:=FileDialog.new()
var load_song:=Button.new()
var original:=Button.new()
var notice:=Label.new()
var toast_time:=0.0

func notify_user(text:String):
	notice.text=text
	notice.visible=true
	toast_time=5.5

func setup_import():
	chooser.access=FileDialog.ACCESS_FILESYSTEM
	chooser.file_mode=FileDialog.FILE_MODE_OPEN_FILE
	chooser.use_native_dialog=true
	chooser.title="选择潮刻工坊导出的四轨 ZIP"
	chooser.filters=PackedStringArray(["*.zip ; 潮刻四轨"])
	add_child(chooser)
	chooser.current_dir=OS.get_system_dir(OS.SYSTEM_DIR_DOWNLOADS)
	chooser.file_selected.connect(import_zip)
	get_window().files_dropped.connect(func(paths:PackedStringArray):
		if paths.size()==1:import_zip(paths[0])
		else:notify_user("一次请选择一个工坊分轨 ZIP"))
	for button in [load_song,original]:
		button.add_theme_font_override("font",font)
		button.add_theme_font_size_override("font_size",15)
		button.focus_mode=Control.FOCUS_NONE
		button.size=Vector2(111 if button==load_song else 83,36)
		for style in ["normal","hover","pressed","disabled"]:
			var box:=StyleBoxFlat.new()
			box.bg_color=Color("28535a") if style in ["normal","disabled"] else RED
			button.add_theme_stylebox_override(style,box)
		add_child(button)
	load_song.text="载入分轨 ZIP"
	load_song.tooltip_text="选择或拖入工坊导出的四条同步 WAV 分轨 ZIP"
	load_song.pressed.connect(func():chooser.popup_centered_ratio(.72))
	original.text="恢复原曲"
	original.tooltip_text="重新播放内置的《小岞，潮生》"
	original.pressed.connect(restore_song)
	notice.position=Vector2(226,85)
	notice.size=Vector2(668,46)
	notice.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	notice.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
	notice.add_theme_font_override("font",font)
	notice.add_theme_font_size_override("font_size",17)
	var panel:=StyleBoxFlat.new()
	panel.bg_color=INK
	notice.add_theme_stylebox_override("normal",panel)
	notice.mouse_filter=Control.MOUSE_FILTER_IGNORE
	notice.hide()
	add_child(notice)

func short_title(width:float,px:int)->String:
	var full:String=$Music.title
	if font.get_string_size(full,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x<=width:return full
	while full.length()>0 and font.get_string_size(full+"…",HORIZONTAL_ALIGNMENT_LEFT,-1,px).x>width:
		full=full.left(-1)
	return full+"…"

func restore_song():
	if worker:return
	$Music.install({})
	notify_user("已恢复《小岞，潮生》")

func import_zip(path:String):
	if worker:
		notify_user("正在读取上一首，请稍候")
		return
	if path.get_extension().to_lower()!="zip":
		notify_user("请拖入工坊导出的四轨 ZIP，无需解压")
		return
	worker=Thread.new()
	if worker.start(Archive.unpack.bind(path))!=OK:
		worker=null
		notify_user("无法开始读取，请稍后再试")
		return
	notify_user("正在核对曲谱和四条分轨…")

func poll_import(dt:float):
	if worker and not worker.is_alive():
		var result=worker.wait_to_finish()
		worker=null
		if not result is Dictionary or not result.has("pcm"):
			notify_user(result.get("error","无法读取分轨包") if result is Dictionary else "无法读取分轨包")
		else:
			$Music.install(result)
			notify_user("已换曲  ·  "+short_title(440,17)+"  ·  "+str($Music.bpm)+" BPM")
	load_song.disabled=worker!=null
	original.disabled=worker!=null or not $Music.custom
	load_song.tooltip_text="当前曲目  "+$Music.title+"   /   选择或拖入工坊导出的四轨 ZIP"
	toast_time-=dt
	notice.visible=toast_time>0 or worker!=null

func _exit_tree():
	if worker:worker.wait_to_finish()

func _ready() -> void:
	font.font_names = PackedStringArray(["PingFang SC","Microsoft YaHei","Noto Sans CJK SC","sans-serif"])
	for slider in [day,shore]:
		slider.min_value = 0
		slider.max_value = 1
		slider.step = .001
		slider.size = Vector2(346,42)
		slider.position = Vector2(48 if slider==day else 462,530)
		slider.value = $Music.night if slider==day else $Music.coast
		slider.focus_mode = Control.FOCUS_ALL
		slider.tooltip_text = "拖动或用方向键微调"
		for key in ["slider","grabber_area","grabber_area_highlight"]:
			var bar := StyleBoxFlat.new()
			bar.bg_color = Color("c4c2ad") if key=="slider" else RED
			bar.content_margin_top=3
			bar.content_margin_bottom=3
			bar.set_corner_radius_all(4)
			slider.add_theme_stylebox_override(key,bar)
		var img := Image.create(24,24,false,Image.FORMAT_RGBA8)
		for y in 24:
			for x in 24:
				var d := Vector2(x-11.5,y-11.5).length()
				img.set_pixel(x,y,INK if d<6 else PAPER if d<9 else INK if d<11 else Color.TRANSPARENT)
		for key in ["grabber","grabber_highlight"]:
			slider.add_theme_icon_override(key,ImageTexture.create_from_image(img))
		add_child(slider)
	toggle.position=Vector2(866,500)
	toggle.size=Vector2(206,62)
	toggle.add_theme_font_override("font",font)
	toggle.add_theme_font_size_override("font_size",19)
	for key in ["normal","hover","pressed"]:
		var box := StyleBoxFlat.new()
		box.bg_color = INK if key=="normal" else RED
		box.set_corner_radius_all(5)
		toggle.add_theme_stylebox_override(key,box)
	toggle.pressed.connect(_pause)
	add_child(toggle)
	back.text="返回漫游  ·  Tab"
	back.position=Vector2(895,26)
	back.size=Vector2(183,43)
	back.add_theme_font_override("font",font)
	back.pressed.connect(switch_mode.bind(true))
	add_child(back)
	walk.size=Vector2(1120,720)
	add_child(walk)
	setup_import()
	switch_mode(true)
	get_tree().auto_accept_quit=false
	get_window().close_requested.connect(shutdown)
	if "--smoke-test" in OS.get_cmdline_user_args():
		walk.save_enabled=false
		var args:=OS.get_cmdline_user_args()
		if args.size()==2:
			import_zip(args[1])
			while worker:await get_tree().process_frame
			print("TIDE_IMPORT ",$Music.custom," ",$Music.title," ",$Music.bpm)
		walk.go(walk.SITES[3])
		await get_tree().create_timer(.5).timeout
		print("TIDE_READY ",$Music.playing," walking ",walk.walking," layers ",$Music.ensemble.stream_count)
		shutdown()

var closing:=false
func shutdown():
	if closing:return
	closing=true
	$Music.stop()
	# Let the audio thread retire synchronized playbacks before engine teardown.
	await get_tree().create_timer(.25).timeout
	get_tree().quit()

func switch_mode(on:bool):
	for child in [day,shore,toggle,back]:child.visible=not on
	walk.visible=on
	load_song.position=Vector2(188,19) if on else Vector2(642,30)
	original.position=load_song.position+Vector2(118,0)
	if on:
		if get_viewport().gui_get_focus_owner():get_viewport().gui_get_focus_owner().release_focus()
	else:
		$Music.village=-1
		day.grab_focus()
	queue_redraw()

func _input(event):
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode==KEY_TAB:
			switch_mode(not walk.visible)
			get_viewport().set_input_as_handled()
		elif walk.visible:
			walk.key(event.keycode)
			get_viewport().set_input_as_handled()

func _pause() -> void:
	$Music.stream_paused = not $Music.stream_paused

func _unhandled_key_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_accept"):
		_pause()
		get_viewport().set_input_as_handled()

func _process(delta: float) -> void:
	poll_import(delta)
	if walk.visible:return
	$Music.set_environment(day.value,shore.value)
	toggle.text = "继续演奏" if $Music.stream_paused else "暂停演奏"
	if not $Music.stream_paused:
		elapsed += delta
	queue_redraw()

func label_at(x:float,y:float,text:String,px:int,color:Color=INK) -> void:
	draw_string(font,Vector2(x,y),text,HORIZONTAL_ALIGNMENT_LEFT,-1,px,color)

func line(x:float,y:float,u:float,v:float,color:Color,width:float=1) -> void:
	draw_line(Vector2(x,y),Vector2(u,v),color,width,true)

func _draw() -> void:
	if walk.visible:return
	var n := day.value
	var c := shore.value
	var sky := Color("efcf99").lerp(Color("192c49"),n)
	var sea := Color("137e83").lerp(Color("102639"),n)
	var foam := Color("a5d8c5").lerp(Color("6294ac"),n)
	var light := Color("ff562c").lerp(Color("fff3ba"),n)
	var text := INK if n<.43 else PAPER
	draw_rect(Rect2(0,0,1120,720),PAPER)
	draw_rect(Rect2(0,0,1120,282),sky)
	var rng := RandomNumberGenerator.new()
	rng.seed=513
	for i in 110:
		draw_circle(Vector2(rng.randf()*1120,rng.randf()*259),rng.randf_range(.5,1.6),Color(PAPER,n*n))
	var sun := Vector2(824+105*n,143-38*n)
	draw_circle(sun,63-21*n,light)
	for j in 2:
		var col := sky.lerp(sea,.37+j*.22)
		for x in range(0,1120,2):
			var h := 253+17*sin(.016*x+j)+9*cos(.032*x)+j*15+4*sin(.084*x)
			line(x,h,x,283,col,2.2)
	draw_rect(Rect2(0,282,1120,166),sea)
	for i in 820:
		var x := rng.randf()*1120
		var y := 284+rng.randf()*162
		x+=sin(elapsed*1.1+y)*4
		var glint := absf(x-sun.x)<rng.randf_range(6,37+.44*(y-282))
		line(x,y,x+rng.randf_range(2,30),y,light if glint else Color(foam,.42),rng.randf_range(.5,2))
	# A fishing boat follows the water, independently of the musical transport.
	var bx := 644+24*sin(elapsed*.09)
	var by := 342+2*sin(elapsed*1.4)
	draw_colored_polygon(PackedVector2Array([Vector2(bx-43,by),Vector2(bx+39,by),Vector2(bx+25,by+12),Vector2(bx-24,by+12)]),INK)
	draw_rect(Rect2(bx-15,by-15,24,15),PAPER)
	draw_rect(Rect2(bx-11,by-12,14,6),INK)
	line(bx-21,by-16,bx+14,by-16,RED,4)
	line(bx+16,by,bx+16,by-43,PAPER,2)
	line(bx+16,by-42,bx+29,by-39,light,4)
	for j in 4:
		var gx := 528+31*j+20*sin(elapsed*.12)
		var gy := 122-11*j+6*sin(.87*elapsed+j)
		var lift := 4+3*sin(3*elapsed+j)
		line(gx-9,gy-lift,gx,gy,text,1.8)
		line(gx,gy,gx+10,gy-lift,text,1.8)
	var edge := 670-250*c
	for x in range(0,int(edge),2):
		var y := 210+125*pow(x/edge,2)+4*sin(x*.09)+2*cos(x*.21)
		line(x,y,x,334+24*(1-x/edge),INK.lerp(Color("081923"),n),2.2)
	for i in 22:
		var x := rng.randf_range(12,edge*.72)
		var y := 212+108*pow(x/edge,2)+rng.randf_range(2,39)
		draw_rect(Rect2(x,y-20,30,20),PAPER.lerp(Color("35505c"),n))
		line(x-2,y-20,x+32,y-20,RED.lerp(INK,n),6)
		draw_rect(Rect2(x+6,y-13,6,8),INK.lerp(light,n))
	for i in 3:
		var x := edge*(.64+i*.135)
		var y := 210+110*pow(x/edge,2)
		var tip := Vector2(x,y-72+i*6)
		line(x,y+10,tip.x,tip.y,PAPER,4)
		for blade in 3:
			draw_line(tip,tip+Vector2.from_angle(blade*TAU/3+elapsed*.47+i)*42,PAPER,3,true)
	label_at(48,49,"T I D E P R E S S     /     0 1",15,text)
	label_at(46,111,short_title(540,42),42,text)
	label_at(48,142,"岛屿配乐实验     ·     "+str($Music.bpm)+" BPM",17,text)
	label_at(48,516,"白昼",20)
	label_at(352,516,"入夜",20)
	label_at(462,516,"石厝",20)
	label_at(766,516,"海岸",20)
	line(48,592,1072,592,Color("bbb9a6"))
	for i in 4:
		var x := 48+267*i
		label_at(x,642,["古琴","竹笛","低弦","潮鼓"][i],18)
		line(x+60,636,x+199,636,Color("d1cdbb"),6)
		line(x+60,636,x+60+139*$Music.levels[i],636,RED,6)
	label_at(48,688,"拖动滑杆改变时辰和位置。四个声部始终同拍，横线显示各声部的混音比例。",15)
