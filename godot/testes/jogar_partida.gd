# Joga uma partida inteira pela interface (carrega nos botões reais) e tira capturas.
# Uso: godot --path godot --script res://testes/jogar_partida.gd -- <pasta> [semente] [adversários]
extends SceneTree
const Mo = preload("res://regras/motor.gd")
var pasta := "/tmp"
var cena
var s: Dictionary
var r := RandomNumberGenerator.new()

func botoes(no: Node, saida: Array) -> Array:
	for c in no.get_children():
		if c is Button: saida.append(c)
		botoes(c, saida)
	return saida

func foto(nome: String) -> void:
	for i in 3: await process_frame
	root.get_texture().get_image().save_png("%s/%s.png" % [pasta, nome])

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() > 0: pasta = args[0]
	var seed := int(args[1]) if args.size() > 1 else 11
	var adv := int(args[2]) if args.size() > 2 else 3
	r.seed = seed
	Engine.time_scale = 30.0
	var jogadores := [{"id": "eu", "nome": "Tu", "companhia": "escuna"}]
	for i in adv: jogadores.append({"id": "b" + str(i), "nome": ["Brás", "Mara", "Duarte", "Rita", "Tomé"][i], "bot": true})
	s = Mo.criar_partida(jogadores, seed)
	Mo.iniciar_ronda(s)
	Sessao.estado = s
	cena = load("res://cenas/partida.tscn").instantiate()
	root.add_child(cena)
	await process_frame
	var fotos := {}
	var guarda := 0
	var acoes_ok := 0
	var acoes_total := 0
	while s.fase != "terminado" and guarda < 4000:
		guarda += 1
		await process_frame
		match s.fase:
			"acontecimento":
				if not fotos.has("ev"):
					fotos.ev = 1; await foto("1-acontecimento")
				cena._negociar()
			"negociacao":
				if not fotos.has("prop") and cena.painel:
					fotos.prop = 1; await foto("2-proposta")
				for b in botoes(cena.painel, []) if cena.painel else []:
					if b.text == ("Aceitar" if r.randf() < 0.6 else "Recusar"):
						b.pressed.emit(); break
			"planeamento":
				if cena.ocupado: continue
				var n = Mo.navio(s, cena.sel) if cena.sel != "" else null
				if n:
					var ops: Array = [n.porto]
					ops.append_array(Mo.vizinhos()[n.porto])
					var dest: String = ops[r.randi() % ops.size()]
					cena._tocar_porto(dest)
					await process_frame
					for k in 2:
						var bs: Array = botoes(cena.painel, []).filter(func(b): return not (b.text in ["×", "−", "+", "Mapa"]) and not b.text.contains("Escolhida") and not b.text.contains("\n("))
						if bs.is_empty(): break
						bs[r.randi() % bs.size()].pressed.emit()
						await process_frame
						await process_frame
					if not fotos.has("porto") and s.ronda >= 2 and cena.plano.acoes.size() == 2:
						fotos.porto = 1; await foto("3-porto")
						cena._fechar_painel(); await foto("4-mapa-ordens")
						cena._abrir_frota(); await foto("5-frota")
						cena._abrir_intriga(); await foto("6-intriga")
						cena._abrir_arquipelago(); await foto("7-arquipelago")
						cena.sala_porto = "estaleiro"; cena._abrir_porto(dest); await foto("7b-estaleiro")
						cena.sala_porto = ""
						cena._propor("b0", cena._fechar_painel); await foto("7c-propor")
						for bt in botoes(cena.painel, []):
							if bt.text == "Propor":
								bt.pressed.emit(); break
						await foto("7d-resposta")
				cena._navegar()
			"combate":
				if cena.painel:
					if not fotos.has("comb"):
						fotos.comb = 1; await foto("8-combate")
					var bs: Array = botoes(cena.painel, [])
					bs[r.randi() % bs.size()].pressed.emit()
			"resolucao":
				if cena.painel and cena.painel.has_node("m/v"):
					for a in s.resumo.acoes.get("eu", []):
						acoes_total += 1
						if a.ok: acoes_ok += 1
					if not fotos.has("res") and s.ronda >= 2:
						fotos.res = 1; await foto("9-resolucao")
					var v: Node = cena.painel.get_node("m/v")
					v.get_child(v.get_child_count() - 1).pressed.emit()
	await foto("10-final")
	print("fase final: ", s.fase, " · rondas: ", s.ronda, " · ações do jogador: ", acoes_ok, "/", acoes_total, " com sucesso · iterações: ", guarda)
	for l in s.resultado: print("  ", l.posicao, ". ", l.nome, " ", l.pontos.total, " PL")
	quit(0 if s.fase == "terminado" else 1)
