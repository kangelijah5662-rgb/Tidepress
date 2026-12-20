extends Control

const Data=preload("data.gd")
const ATLAS=preload("atlas.svg")
const PAPER=Color("fff1cb")
const INK=Color("123941")
const RED=Color("c34a2d")
const GOLD=Color("ffcb67")
const CENTER=Vector2(560,332)
const SITES=[Vector2(240,300),Vector2(828,504),Vector2(840,828),Vector2(1200,1056),Vector2(1620,648)]
const TITLES=["西村石厝","北岭风车","老街琴院","南湾听潮","东岬灯塔"]
var shore:=PackedVector2Array()
var grid:=AStarGrid2D.new()
var hero:=Vector2(930,896)
var route:=PackedVector2Array()
var stamps:=0
var hour:=16.0
var clock_on:=true
var overview:=true
var walking:=false
var face:=1
var t:=0.0
var density:=0.0
var closeness:=0.0
var dark:=0.0
var nearby:= -1
var message:=""
var ttl:=0.0
var trail:Array[Vector2]=[]
var save_enabled:=true
var footsteps:Array[Vector2]=[]
var export_dialog:=FileDialog.new()
var pending_path:Dictionary={}
@onready var music=get_parent().get_node("Music")
@onready var font:Font=get_parent().font

func _ready():
	mouse_filter=MOUSE_FILTER_STOP
	footsteps.append(hero)
	export_dialog.access=FileDialog.ACCESS_FILESYSTEM
	export_dialog.file_mode=FileDialog.FILE_MODE_SAVE_FILE
	export_dialog.use_native_dialog=true
	export_dialog.title="保存足迹，再拖入潮刻工坊"
	export_dialog.filters=PackedStringArray(["*.json ; TidePath"])
	add_child(export_dialog)
	export_dialog.current_dir=OS.get_system_dir(OS.SYSTEM_DIR_DOWNLOADS)
	export_dialog.file_selected.connect(write_path)
	export_dialog.canceled.connect(func():pending_path.clear())
	for pair in Data.SHORE: shore.append(Vector2(pair[0],pair[1]))
	grid.region=Rect2i(0,0,76,50)
	grid.cell_size=Vector2(24,24)
	grid.diagonal_mode=AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	grid.update()
	for y in 50:
		for x in 76:
			grid.set_point_solid(Vector2i(x,y),not land(Vector2(x,y)*24))
	if save_enabled and FileAccess.file_exists("user://walk.dat"):
		stamps=FileAccess.open("user://walk.dat",FileAccess.READ).get_8()&31

func path_data()->Dictionary:
	var samples:=footsteps.duplicate()
	if samples.back().distance_to(hero)>.01:samples.append(hero)
	var points:=[]
	for point in samples:
		points.append([snappedf(point.x/12-76,.001),snappedf(point.y/12-68,.001)])
	return {"format":"TidePath/1","points":points}

func ask_path():
	if not pending_path.is_empty():return
	pending_path=path_data()
	if pending_path.points.size()<2:
		pending_path.clear()
		message="先走几步，再把足迹带回工坊"
		ttl=4
		return
	export_dialog.current_file="TidePath-"+Time.get_datetime_string_from_system().replace(":","-")+".json"
	export_dialog.popup_centered_ratio(.72)

func write_path(path:String):
	if path.get_extension().to_lower()!="json":path+=".json"
	var file:=FileAccess.open(path,FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify(pending_path))
		file.flush()
		message="足迹已保存  ·  把 JSON 文件拖入潮刻工坊作曲" if file.get_error()==OK else "写入失败，请检查磁盘空间"
		file.close()
	else:message="无法保存，请换一个可写文件夹"
	pending_path.clear()
	ttl=6

func land(p:Vector2)->bool:
	return Geometry2D.is_point_in_polygon(p,shore)

func nearest(p:Vector2)->Vector2i:
	var best:=Vector2i.ZERO
	var d:=INF
	for y in 50:
		for x in 76:
			var cell:=Vector2i(x,y)
			var dist:=p.distance_squared_to(Vector2(cell)*24)
			if dist<d and not grid.is_point_solid(cell):
				d=dist
				best=cell
	return best

func go(p:Vector2):
	var start:=nearest(hero)
	var end:=nearest(p)
	route=grid.get_point_path(start,end)
	if land(p):route.append(p)
	overview=false

func zoom()->float:return .445 if overview else 1.18
func camera()->Vector2:return Vector2(912,600) if overview else hero
func screen(p:Vector2)->Vector2:return CENTER+(p-camera())*zoom()
func world(p:Vector2)->Vector2:return camera()+(p-CENTER)/zoom()

func _gui_input(e):
	if e is InputEventMouseButton and e.pressed and e.button_index==MOUSE_BUTTON_LEFT:
		var p:Vector2=e.position
		if p.y<74:
			if p.x>=962:get_parent().switch_mode(false)
			elif p.x>=843:music.stream_paused=not music.stream_paused
			elif p.x>=724:overview=not overview
			elif p.x>=545:clock_on=not clock_on
			elif p.x>=396:ask_path()
		elif p.y<593:
			var target:=world(p)
			for i in 5:
				var offset:=p-screen(SITES[i])
				if offset.length()<23 or (absf(offset.x)<54 and offset.y>=-64 and offset.y<=-31):
					target=SITES[i]
			go(target)
		elif p.y<638:
			for i in 5:
				if absf(p.x-(120+i*220))<105:go(SITES[i])
		accept_event()

func key(k:int):
	match k:
		KEY_M:overview=not overview
		KEY_T:clock_on=not clock_on
		KEY_P:ask_path()
		KEY_N:hour=fmod(hour+12,24)
		KEY_SPACE:music.stream_paused=not music.stream_paused
		KEY_ESCAPE:route.clear()
		KEY_1,KEY_2,KEY_3,KEY_4,KEY_5:go(SITES[k-KEY_1])

func move(dir:Vector2,dt:float):
	var before:=hero
	if dir.length_squared()>0:
		route.clear()
		var delta:=dir.normalized()*dt*158
		if land(hero+Vector2(delta.x,0)):hero.x+=delta.x
		if land(hero+Vector2(0,delta.y)):hero.y+=delta.y
	elif not route.is_empty():
		var next:=hero.move_toward(route[0],dt*155)
		if land(next):hero=next
		else:route.clear()
		if not route.is_empty() and hero.distance_to(route[0])<.01:route.remove_at(0)
	if footsteps.back().distance_to(hero)>=12:
		footsteps.append(hero)
		if footsteps.size()>4095:footsteps.pop_front()
	walking=hero.distance_squared_to(before)>.001
	if absf(hero.x-before.x)>.01:face=1 if hero.x>before.x else -1
	if trail.is_empty() or trail.back().distance_to(hero)>13:
		trail.append(hero)
		if trail.size()>14:trail.pop_front()

func sense():
	var dist:=INF
	for i in shore.size():
		dist=minf(dist,hero.distance_to(Geometry2D.get_closest_point_to_segment(hero,shore[i-1],shore[i])))
	closeness=1-smoothstep(8,210,dist)
	var count:=0.0
	for cell in Data.CELLS:
		var d:=hero.distance_squared_to(Vector2(cell[0],cell[1]))
		if d<10000:count+=cell[2]*(1-d/10000)
	density=clampf(count/470,0,1)
	dark=smoothstep(.1,.87,.5+.5*cos(hour*TAU/24))
	music.set_environment(dark,closeness)
	music.set("village",density)
	nearby=-1
	for i in 5:
		if hero.distance_to(SITES[i])<47:
			nearby=i
			if not (stamps & (1<<i)):
				stamps|=1<<i
				if save_enabled:
					var f:=FileAccess.open("user://walk.dat",FileAccess.WRITE)
					if f:f.store_8(stamps)
				message="收录  ·  "+TITLES[i] if stamps!=31 else "五处已集齐  ·  这座岛的声音，你都走过了"
				ttl=4.0

func _process(dt):
	if not visible or not pending_path.is_empty():return
	t+=dt
	ttl=maxf(0,ttl-dt)
	if clock_on:hour=fmod(hour+dt*.14,24)
	var dir:=Input.get_vector("ui_left","ui_right","ui_up","ui_down")
	dir+=Vector2(int(Input.is_physical_key_pressed(KEY_D))-int(Input.is_physical_key_pressed(KEY_A)),int(Input.is_physical_key_pressed(KEY_S))-int(Input.is_physical_key_pressed(KEY_W)))
	move(dir,minf(dt,.1))
	sense()
	queue_redraw()

func txt(p:Vector2,s:String,px:int,col:Color=PAPER,width:float=-1):
	draw_string(font,p,s,HORIZONTAL_ALIGNMENT_CENTER if width>0 else HORIZONTAL_ALIGNMENT_LEFT,width,px,col)
func box(p:Vector2,sz:Vector2,col:Color):
	draw_rect(Rect2(p,sz),col)
func stroke(a:Vector2,b:Vector2,col:Color,w:float=2):
	draw_line(a,b,col,w,true)
func badge(p:Vector2,s:String,width:float,active:bool=false):
	box(p,Vector2(width,34),GOLD if active else Color("28535a"))
	txt(p+Vector2(0,23),s,15,INK if active else PAPER,width)

func _draw():
	var ocean:=Color("166e7a").lerp(Color("09263f"),dark)
	box(Vector2.ZERO,size,ocean)
	var rng:=RandomNumberGenerator.new()
	rng.seed=1517
	for i in 460:
		var p:=Vector2(rng.randf()*1120,rng.randf()*593)
		p.x+=4*sin(t+p.y)
		stroke(p,p+Vector2(rng.randf_range(3,24),0),Color(PAPER,.14),1.5)
	draw_texture_rect(ATLAS,Rect2(screen(Vector2.ZERO),ATLAS.get_size()*zoom()),false,Color.WHITE.lerp(Color("5672a2"),dark))
	if dark>.1:
		for j in range(0,Data.CELLS.size(),3):
			var cell=Data.CELLS[j]
			var p:=screen(Vector2(cell[0],cell[1]))
			draw_circle(p,2.8*zoom(),Color(GOLD,dark*.18))
			draw_circle(p,1.1*zoom(),Color(GOLD,dark*.94))
	# Rotor and lighthouse lantern sit beside their listening marks.
	for j in 3:
		var p:=screen(SITES[1]+Vector2(-68+j*44,-56))
		stroke(p,p+Vector2(0,27)*zoom(),PAPER,3)
		for k in 3:stroke(p,p+Vector2.from_angle(t*.6+k*TAU/3+j)*23*zoom(),PAPER,2.4)
	var lamp:=screen(SITES[4]+Vector2(29,-40))
	stroke(lamp,lamp+Vector2(0,31)*zoom(),PAPER,11*zoom())
	stroke(lamp+Vector2(0,12)*zoom(),lamp+Vector2(0,19)*zoom(),RED,11*zoom())
	draw_circle(lamp,7*zoom(),GOLD)
	draw_circle(lamp,(13+4*sin(t*2))*zoom(),Color(GOLD,.23))
	for i in trail.size():draw_circle(screen(trail[i]),2,Color(INK,i/16.0))
	if not route.is_empty():
		var path:=PackedVector2Array([screen(hero)])
		for p in route:path.append(screen(p))
		draw_polyline(path,INK,5,true)
		draw_polyline(path,GOLD,2,true)
		draw_arc(path[-1],10,0,TAU,32,GOLD,3,true)
	for i in 5:
		var p:=screen(SITES[i])
		var got:bool=(stamps&(1<<i))!=0
		draw_arc(p,20+3*sin(t*2),0,TAU,48,PAPER,2,true)
		draw_circle(p,15,INK if got else RED)
		txt(p+Vector2(-14,6),str(i+1),16,PAPER,28)
		var q:=p+Vector2(-53,-62)
		box(q,Vector2(106,28),INK)
		txt(q+Vector2(0,20),TITLES[i],15,GOLD if got else PAPER,106)
	var p:=screen(hero)
	var bob:=absf(sin(t*11))*3 if walking else sin(t*2)*.7
	draw_circle(p,12,Color(INK,.32))
	draw_arc(p,16,0,TAU,32,PAPER,2,true)
	for side in [-1,1]:
		var gait:float=sin(t*11)*4*side if walking else 0.0
		stroke(p+Vector2(side*3,-10),p+Vector2(side*4+gait,-2),INK,5)
	p.y-=bob
	draw_circle(p+Vector2(0,-16),11,INK)
	draw_circle(p+Vector2(0,-16),9,Color("ff5735"))
	stroke(p+Vector2(-4*face,-20),p+Vector2(-17*face,-17+sin(t*6)*2),RED,5)
	draw_circle(p+Vector2(face*2,-26),8,PAPER)
	draw_circle(p+Vector2(face*6,-26),1.6,INK)
	draw_circle(p+Vector2(0,-34),10,INK)
	draw_circle(p+Vector2(0,-34),8,GOLD)
	stroke(p+Vector2(-13,-30),p+Vector2(13,-30),INK,6)
	stroke(p+Vector2(-12,-30),p+Vector2(12,-30),GOLD,3)
	box(Vector2.ZERO,Vector2(1120,74),INK)
	txt(Vector2(18,31),get_parent().short_title(162,20),20)
	txt(Vector2(18,55),str(music.bpm)+" BPM    /    "+str(String.num_int64(stamps,2).count("1"))+" 处已收录",14,GOLD)
	badge(Vector2(396,20),"导出足迹  P",134,true)
	badge(Vector2(545,20),"%02d:%02d   %s"%[int(hour),int(hour*60)%60,"时钟运行" if clock_on else "时钟暂停"],164)
	badge(Vector2(724,20),"返回近景" if overview else "全岛地图",105,overview)
	badge(Vector2(843,20),"继续音乐" if music.stream_paused else "暂停音乐",105)
	badge(Vector2(962,20),"切到混音台",134,true)
	if ttl>0:
		box(Vector2(338,88),Vector2(444,36),INK)
		txt(Vector2(338,113),message,17,GOLD,444)
	box(Vector2(0,593),Vector2(1120,127),PAPER)
	for i in 5:
		var got:bool=(stamps&(1<<i))!=0
		var x:=20+220*i
		box(Vector2(x,603),Vector2(200,30),INK if got else Color("e5d6ae"))
		txt(Vector2(x,624),str(i+1)+"   "+TITLES[i]+("   已收录" if got else ""),15,PAPER if got else INK,200)
	for i in 4:
		var x:=28+274*i
		txt(Vector2(x,664),["古琴","竹笛","低弦","潮鼓"][i],16,INK)
		stroke(Vector2(x+52,658),Vector2(x+219,658),Color("cebf9b"),5)
		stroke(Vector2(x+52,658),Vector2(x+52+167*music.levels[i],658),RED,5)
	txt(Vector2(28,701),"方向键 / WASD 行走    点击地图或地名寻路    M 全岛    N 昼夜    T 时钟    空格 音乐    Tab 混音台",15,INK)
	txt(Vector2(892,701),"聚落 %d%%   近海 %d%%"%[roundi(density*100),roundi(closeness*100)],15,INK)
