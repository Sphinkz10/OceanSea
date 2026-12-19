# Entra numa sala do servidor e joga a partida pela interface real, como um telemóvel.
# Uso: SOL_SERVIDOR=ws://localhost:8091/ws godot --path godot --script res://testes/jogar_rede.gd -- <pasta> <código>
extends SceneTree
const Mo = preload("res://regras/motor.gd")
var pasta := "/tmp"
var cena
var r := RandomNumberGenerator.new()

func botoes(no: Node, saida: Array) -> Array:
	if no == null: return saida
	for c in no.get_children():
		if c is Button: saida.append(c)
		botoes(c, saida)
	return saida

func carregar(txt: String) -> bool:
	for b in botoes(cena.painel, []):
		if b.text == txt:
			b.pressed.emit(); return true
	return false

func foto(nome: String) -> void:
	for i in 3: await process_frame
	root.get_texture().get_image().save_png("%s/%s.png" % [pasta, nome])

func _init() -> void:
	var args := OS.get_cmdline_user_args()
	pasta = args[0]
	r.seed = 7
	var rede := Rede.obter(self)
	var chegou := [null]
	var ouvir := func(m): if m.get("estado") is Dictionary: chegou[0] = m.estado
	rede.mensagem.connect(ouvir)
	rede.entrar(args[1], "Dantas")
	var t0 := Time.get_ticks_msec()
	while chegou[0] == null and Time.get_ticks_msec() - t0 < 60000: await process_frame
	if chegou[0] == null:
		print("FALHOU: a partida não começou"); quit(1); return
	rede.mensagem.disconnect(ouvir)
	Sessao.estado = chegou[0]
	cena = load("res://cenas/partida.tscn").instantiate()
	root.add_child(cena)
	var fotos := {}
	var quadro := 0
	var cortes := 0
	var alterou := false
	var propos := false
	t0 = Time.get_ticks_msec()
	while cena.s.fase != "terminado" and Time.get_ticks_msec() - t0 < 500000:
		await process_frame
		quadro += 1
		if quadro % 12: continue
		var s: Dictionary = cena.s
		match s.fase:
			"acontecimento": carregar("Continuar")
			"negociacao":
				if cena.ecra_rede.begins_with("proposta:"):
					if not fotos.has("prop"):
						fotos.prop = 1; await foto("rede-2-proposta")
					carregar("Aceitar" if r.randf() < 0.6 else "Recusar")
				elif cena.ecra_rede == "negociacao":
					if not fotos.has("neg"):
						fotos.neg = 1; await foto("rede-1-negociacao")
					if not propos:
						propos = true
						for j in s.jogadores:
							if j.id != cena.EU and not j.bot:
								cena._propor(j.id, cena._proxima_proposta); break
					else: carregar("Seguir para as ordens")
				elif cena.ecra_rede == "propor": carregar("Propor")
			"planeamento":
				if cena.enviado:
					if not fotos.has("espera"):
						fotos.espera = 1; await foto("rede-4-espera")
					if not alterou and s.ronda == 1:
						alterou = true
						for b in botoes(cena.fichas, []): b.pressed.emit()
					continue
				if cena.ocupado: continue
				# na ronda 2, o telemóvel perde a rede a meio das ordens
				if s.ronda == 2 and cortes == 0:
					cortes = 1; rede.ws.close()
				if not rede.ligada: continue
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
					if not fotos.has("porto"):
						fotos.porto = 1; await foto("rede-3-porto")
				cena._navegar()
			"combate":
				if cena.ecra_rede.begins_with("combate:"):
					if not fotos.has("comb"):
						fotos.comb = 1; await foto("rede-5-combate")
					var bs: Array = botoes(cena.painel, [])
					bs[r.randi() % bs.size()].pressed.emit()
			"resolucao":
				if cena.painel and cena.painel.has_node("m/v"):
					if not fotos.has("res"):
						fotos.res = 1; await foto("rede-6-resolucao")
					var v: Node = cena.painel.get_node("m/v")
					v.get_child(v.get_child_count() - 1).pressed.emit()
	await foto("rede-7-final")
	print("fase final: ", cena.s.fase, " · ronda ", cena.s.ronda, " · cortes de rede recuperados: ", cortes)
	quit(0 if cena.s.fase == "terminado" else 1)
