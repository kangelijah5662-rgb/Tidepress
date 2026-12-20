extends AudioStreamPlayer
## Attach to one AudioStreamPlayer. Copy the entire tide folder together.
## night = 0 at noon, 1 after sunset. coast = 0 inland, 1 by the surf.

const STEMS = [preload("qin.wav"), preload("dizi.wav"), preload("strings.wav"), preload("drums.wav")]
@export_range(0, 1) var night := 0.12
@export_range(0, 1) var coast := 0.65
@export_range(0.05, 8) var fade_seconds := 1.6
@export var play_on_ready := true
## Optional settlement density. A negative value keeps the original two-axis mix.
var village := -1.0
var levels := PackedFloat32Array([0,0,0,0])
var ensemble := AudioStreamSynchronized.new()

var title:="小岞，潮生"
var bpm:=74
var custom:=false

func _ready() -> void:
	install({},play_on_ready)

# The caller validates the complete bundle off-thread before replacing any audio.
func install(bundle:Dictionary,autostart:=true) -> void:
	var next:=AudioStreamSynchronized.new()
	next.stream_count=4
	var frames:=-1
	for i in 4:
		var layer:=AudioStreamWAV.new()
		if bundle.is_empty():
			layer=STEMS[i].duplicate()
		else:
			layer.format=AudioStreamWAV.FORMAT_16_BITS
			layer.stereo=true
			layer.mix_rate=44100
			layer.data=bundle.pcm[i]
		if layer.format!=AudioStreamWAV.FORMAT_16_BITS or not layer.stereo or layer.mix_rate!=44100:
			push_error("Expected stereo 44.1 kHz PCM16. Disable import compression and resampling.")
			return
		@warning_ignore("integer_division")
		var length_frames:=layer.data.size()/4
		if frames!=-1 and frames!=length_frames:
			push_error("All four stems must have the same frame count.")
			return
		frames=length_frames
		layer.loop_begin=0
		layer.loop_end=frames
		layer.loop_mode=AudioStreamWAV.LOOP_FORWARD
		next.set_sync_stream(i,layer)
	var paused:=stream_paused
	stop()
	ensemble=next
	stream=ensemble
	custom=not bundle.is_empty()
	title=bundle.get("title","小岞，潮生")
	bpm=bundle.get("bpm",74)
	_mix_layers(1.0)
	if autostart:
		play()
		stream_paused=paused

func set_environment(darkness: float, proximity: float) -> void:
	night = clampf(darkness,0,1)
	coast = clampf(proximity,0,1)

func _process(delta: float) -> void:
	# Reach 95% of the target within fade_seconds, regardless of frame rate.
	_mix_layers(1.0-exp(-3.0*delta/maxf(.05,fade_seconds)))

func _mix_layers(weight: float) -> void:
	var n := smoothstep(0,1,night)
	var c := smoothstep(0,1,coast)
	var target := [1.0-.52*c, (1.0-n)*(.42+.58*c), .17+.83*n, c*(1.0-.44*n)]
	if village>=0:
		target[0]*=.34+.66*village
		target[1]*=1-.40*village
	for i in 4:
		levels[i] = lerpf(levels[i],target[i],weight)
		ensemble.set_sync_stream_volume(i,linear_to_db(maxf(.00001,levels[i]*.82)))
