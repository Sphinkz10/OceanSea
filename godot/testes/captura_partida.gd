extends SceneTree
const Mo = preload("res://regras/motor.gd")
func _init() -> void:
	var s := Mo.criar_partida([{"id": "eu", "nome": "Tu", "companhia": "escuna"}, {"id": "b0", "nome": "Brás", "bot": true}, {"id": "b1", "nome": "Mara", "bot": true}], 7)
	Mo.iniciar_ronda(s)
	Guardar.gravar(s)
	var lido = Guardar.carregar()
	print("guardar/carregar igual: ", JSON.stringify(lido) == JSON.stringify(s))
	Sessao.estado = lido
	root.add_child(load("res://cenas/partida.tscn").instantiate())
	for i in 5: await process_frame
	root.get_texture().get_image().save_png(OS.get_cmdline_user_args()[0])
	Guardar.apagar()
	quit()
