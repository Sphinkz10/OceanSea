extends SceneTree
func _init() -> void:
	var cena: Node = load("res://cenas/menu.tscn").instantiate()
	root.add_child(cena)
	await process_frame
	await process_frame
	var args := OS.get_cmdline_user_args()
	if args.size() > 1 and args[1] == "nova": cena._abrir_nova()
	if args.size() > 1 and args[1] == "opcoes": cena._abrir_opcoes()
	await process_frame
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png(args[0])
	quit()
