extends SceneTree
var bad:=false
func verify(ok:bool,msg:String):
	if not ok:
		push_error(msg)
		bad=true
func _initialize():call_deferred("run")
func run():
	var d=load("res://demo.tscn").instantiate()
	d.walk.save_enabled=false
	root.add_child(d)
	var w=d.walk
	w.set_process(false)
	verify(w.visible and w.overview,"default map")
	var before=w.hero
	w.move(Vector2.RIGHT,.05)
	verify(w.hero.x>before.x,"walk")
	var total:=0
	for cell in w.Data.CELLS:total+=cell[2]
	verify(total==7027,"density")
	var low:=1.0
	var high:=0.0
	for i in 5:
		var click:=InputEventMouseButton.new()
		click.button_index=MOUSE_BUTTON_LEFT
		click.pressed=true
		click.position=Vector2(120+220*i,617)
		w._gui_input(click)
		for j in 1800:
			w.move(Vector2.ZERO,1.0/60)
			if not w.land(w.hero):verify(false,"escaped island")
			if w.route.is_empty():break
		w.sense()
		print(i," ",w.hero," coast ",w.closeness," density ",w.density)
		low=minf(low,w.closeness)
		high=maxf(high,w.closeness)
		verify(w.hero.distance_to(w.SITES[i])<2,"destination "+str(i))
	w.pending_path=w.path_data()
	var target:="user://walk-test-"+str(Time.get_ticks_usec())+".json"
	w.write_path(target)
	var result=JSON.parse_string(FileAccess.get_file_as_string(target))
	verify(result.format=="TidePath/1" and result.points.size()>100 and result.points.size()<=4096,"path schema")
	verify(result.points[0]==[1.5,6.667] and result.points.back()==[59.0,-14.0],"east/south conversion")
	if "--sample" in OS.get_cmdline_user_args():DirAccess.copy_absolute(ProjectSettings.globalize_path(target),ProjectSettings.globalize_path("res://../release/漫游/五站足迹.json"))
	print("TidePath points ",result.points.size()," first ",result.points[0]," last ",result.points.back())
	DirAccess.remove_absolute(ProjectSettings.globalize_path(target))
	verify(w.stamps==31 and high-low>.4,"collection and environment")
	w.hour=12
	w.sense()
	verify(w.dark<.01,"day")
	w.key(KEY_N)
	w.sense()
	verify(w.dark>.99,"night")
	d.switch_mode(false)
	verify(not w.visible and d.day.visible,"mixer")
	d.switch_mode(true)
	verify(w.visible and not d.day.visible,"walk")
	d.get_node("Music").stop()
	d.queue_free()
	await create_timer(.3).timeout
	quit(1 if bad else 0)
