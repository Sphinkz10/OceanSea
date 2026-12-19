extends SceneTree
const Mo = preload("res://regras/motor.gd")
func _init() -> void:
	var a := OS.get_cmdline_user_args()
	var s := Mo.criar_partida([{"id": "eu", "nome": "Tu", "companhia": "escuna"}, {"id": "b0", "nome": "Brás", "bot": true}, {"id": "b1", "nome": "Mara", "bot": true}, {"id": "b2", "nome": "Duarte", "bot": true}], 105)
	Mo.iniciar_ronda(s)
	Mo.abrir_negociacao(s); Mo.abrir_planeamento(s)
	Sessao.estado = s
	var c = load("res://cenas/partida.tscn").instantiate()
	root.add_child(c)
	for i in 6: await process_frame
	if a.size() > 1 and a[1] == "porto": c._tocar_porto("PR")
	if a.size() > 1 and a[1] == "info": c._abrir_porto("IE")
	if a.size() > 1 and a[1] == "estaleiro":
		c._tocar_porto("PR"); c.sala_porto = "estaleiro"; c._abrir_porto("PR")
	if a.size() > 1 and a[1] == "taberna": c._abrir_intriga()
	if a.size() > 1 and a[1] == "noite": c._mostrar_acontecimento()
	if a.size() > 1 and a[1] == "acordo":
		Mo.propor_acordo(s, "b0", {"para": "eu", "pacto": true, "dar": {"moedas": 1}, "texto": "Paz nesta ronda?"})
		c._proxima_proposta()
	if a.size() > 1 and a[1] == "combate":
		s.combates = [{"id": "c1", "atacante": "eu", "defensor": "b0", "navioA": Mo.navios_de(s, "eu")[0].id, "navioD": Mo.navios_de(s, "b0")[0].id, "anonimo": false, "escolhas": {}, "resultado": null}]
		c._proximo_combate()
	for i in 6: await process_frame
	root.get_texture().get_image().save_png(a[0])
	quit()
