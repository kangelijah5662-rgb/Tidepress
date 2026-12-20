extends SceneTree
var failed := false
func check(ok:bool,what:String) -> void:
	if not ok:
		push_error(what)
		failed=true

func _initialize() -> void:
	call_deferred("run")

func run() -> void:
	var capture := AudioEffectCapture.new()
	capture.buffer_length=2
	AudioServer.add_bus_effect(0,capture)
	var demo=load("res://demo.tscn").instantiate()
	demo.walk.save_enabled=false
	root.add_child(demo)
	demo.switch_mode(false)
	var player=demo.get_node("Music")
	check(player.playing,"Player did not start")
	for i in 4:
		var layer=player.ensemble.get_sync_stream(i)
		check(layer.loop_begin==0 and layer.loop_end==roundi(44100.0*1920/74) and layer.loop_mode==1,"Loop bounds")
	await create_timer(.7).timeout
	var initial=peak(capture)
	check(initial>.005,"Silent opening")
	demo.day.value=1
	demo.shore.value=0
	await create_timer(2).timeout
	check(player.levels[1]<.04 and player.levels[2]>.96 and player.levels[3]<.04,"Night mix")
	demo.shore.value=1
	demo.day.value=0
	await create_timer(2).timeout
	check(player.levels[1]>.95 and player.levels[2]<.22 and player.levels[3]>.95,"Day mix")
	demo.toggle.pressed.emit()
	check(player.stream_paused,"Pause")
	demo.toggle.pressed.emit()
	check(not player.stream_paused,"Resume")
	player.set_process(false)
	for i in 4: player.ensemble.set_sync_stream_volume(i,-100)
	await create_timer(.2).timeout
	capture.clear_buffer()
	await create_timer(.45).timeout
	var quiet=peak(capture)
	check(quiet<.0001,"Live layer gain did not affect actual audio")
	for i in 4: player.ensemble.set_sync_stream_volume(i,-6)
	player.pitch_scale=4
	player.play(25.62)
	capture.clear_buffer()
	await create_timer(.55).timeout
	var after=peak(capture)
	check(player.playing and after>.005,"Loop or gain restoration failed")
	print("Opening peak ",initial," muted ",quiet," wrap ",after)
	player.stop()
	AudioServer.remove_bus_effect(0,0)
	demo.queue_free()
	await create_timer(.25).timeout
	quit(1 if failed else 0)

func peak(capture:AudioEffectCapture) -> float:
	var v:=0.0
	for frame in capture.get_buffer(capture.get_frames_available()):
		v=maxf(v,frame.length())
	return v
