extends SceneTree
var failed:=false
func verify(ok:bool,what:String):
	if not ok:
		push_error(what)
		failed=true
func _initialize():call_deferred("run")
func run():
	var args:=OS.get_cmdline_user_args()
	if args.size()<2:
		printerr("Pass a non-74 BPM workshop ZIP and negative fixture directory after --")
		quit(2)
		return
	var d=load("res://demo.tscn").instantiate()
	d.walk.save_enabled=false
	root.add_child(d)
	var m=d.get_node("Music")
	var capture:=AudioEffectCapture.new()
	capture.buffer_length=2
	AudioServer.add_bus_effect(0,capture)
	d.import_zip(args[0])
	while d.worker:await process_frame
	print(d.notice.text)
	verify(m.custom and m.bpm!=74 and m.playing,"changed tempo and playback")
	var expected:=roundi(44100.0*1920/m.bpm)
	for i in 4:
		var layer=m.ensemble.get_sync_stream(i)
		verify(layer.loop_end==expected and layer.loop_begin==0 and layer.loop_mode==1,"sync bounds")
	capture.clear_buffer()
	m.play(float(expected)/44100-.18)
	await create_timer(.75).timeout
	var peak:=0.0
	for frame in capture.get_buffer(capture.get_frames_available()):peak=maxf(peak,frame.length())
	verify(peak>.001 and m.playing,"audible across wrap")
	var saved=m.ensemble
	var cases:=0
	for file in DirAccess.get_files_at(args[1]):
		if not file.ends_with(".zip"):continue
		cases+=1
		d.import_zip(args[1].path_join(file))
		while d.worker:await process_frame
		print(file,"  ",d.notice.text)
		verify(m.ensemble==saved and m.playing and not d.notice.text.begins_with("已换曲"),"rejected "+file)
	verify(cases>=9,"negative cases")
	d.switch_mode(false)
	d.day.value=1
	d.shore.value=0
	await create_timer(2).timeout
	verify(m.levels[2]>.96 and m.levels[1]<.04,"adaptive mix")
	m.stream_paused=true
	d.restore_song()
	verify(not m.custom and m.bpm==74 and m.stream_paused,"restore while paused")
	m.stream_paused=false
	capture.clear_buffer()
	await create_timer(.7).timeout
	var restored:=0.0
	for frame in capture.get_buffer(capture.get_frames_available()):restored=maxf(restored,frame.length())
	print("Imported wrap peak ",peak," restored peak ",restored)
	verify(restored>.001 and m.playing,"restored audio")
	m.stop()
	AudioServer.remove_bus_effect(0,0)
	d.queue_free()
	await create_timer(.35).timeout
	quit(1 if failed else 0)
