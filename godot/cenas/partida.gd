# Partida a solo sobre o ecrã de referência 02-Mapa.
# O mapa é o ecrã principal: os portos, os navios, a barra de recursos, os três botões redondos
# e a bússola "Navegar" são os do desenho. Tudo o resto abre por cima do mapa.
extends Control

const Mo = preload("res://regras/motor.gd")
const B = preload("res://regras/bots.gd")
const D = preload("res://regras/dados.gd")

const REF := Vector2(1672, 941)
const EU := "eu"
# Centro de cada ilha no desenho e ponto de ancoragem (mar junto à ilha).
const ILHA := {
	"SC": Vector2(400, 165), "BF": Vector2(245, 275), "SB": Vector2(320, 640), "PR": Vector2(760, 395),
	"TO": Vector2(1065, 345), "IC": Vector2(1420, 195), "IE": Vector2(1330, 650), "IP": Vector2(985, 810), "IN": Vector2(1612, 280),
}
const ANCORA := {
	"SC": Vector2(590, 255), "BF": Vector2(175, 475), "SB": Vector2(600, 705), "PR": Vector2(885, 545),
	"TO": Vector2(1160, 420), "IC": Vector2(1250, 300), "IE": Vector2(1165, 575), "IP": Vector2(835, 790), "IN": Vector2(1545, 365),
}
const ETIQUETA := {
	"SC": Vector2(400, 232), "BF": Vector2(250, 345), "SB": Vector2(300, 545), "PR": Vector2(740, 300),
	"TO": Vector2(1085, 298), "IC": Vector2(1375, 292), "IE": Vector2(1375, 775), "IP": Vector2(975, 736), "IN": Vector2(1530, 232),
}
const PESO := {"contrato": 0, "vender": 1, "influenciar": 2, "comprar": 3, "investir": 4}

var s: Dictionary
var palco: Control
var rotas: Control
var camada_navios: Control
var nos_navio := {}
var sel := ""                 # navio selecionado
var plano := {"movimentos": {}, "acoes": []}
var qtds := {}
var painel: Control
var sala_porto := ""
var painel_porto := ""
var lbl := {}
var dica: Label
var fichas: HBoxContainer
var ocupado := false          # durante animações e ecrãs modais de fase

func _ready() -> void:
	s = Sessao.estado
	_carregar_dicas()
	_construir()
	get_viewport().size_changed.connect(_ajustar)
	_ajustar()
	_entrar_fase()

# ---------- construção ----------
func _construir() -> void:
	var fundo := TextureRect.new()
	fundo.texture = load("res://arte/ecras/mapa-fundo.webp")
	fundo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	fundo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	fundo.set_anchors_preset(PRESET_FULL_RECT)
	add_child(fundo)
	palco = Control.new()
	palco.size = REF
	add_child(palco)
	var arte := TextureRect.new()
	arte.texture = load("res://arte/ecras/mapa-jogo.webp")
	arte.size = REF
	arte.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	arte.mouse_filter = MOUSE_FILTER_STOP
	arte.gui_input.connect(_toque_mapa)
	palco.add_child(arte)
	rotas = Control.new()
	rotas.size = REF
	rotas.mouse_filter = MOUSE_FILTER_IGNORE
	rotas.draw.connect(_desenhar_rotas)
	palco.add_child(rotas)
	for p in D.PORTOS:
		var e := Estilo.etiqueta(D.PORTOS[p].nome, 40)
		e.mouse_filter = MOUSE_FILTER_IGNORE
		e.size = Vector2(420, 54)
		e.position = ETIQUETA[p] - Vector2(210, 27)
		palco.add_child(e)
		lbl["porto_" + p] = e
	camada_navios = Control.new()
	camada_navios.size = REF
	camada_navios.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(camada_navios)
	# barra de recursos (números por cima da barra do desenho)
	lbl.moedas = _num(Vector2(262, 55), 38)
	var estrela := TextureRect.new()
	estrela.texture = load("res://arte/icones/icone_estrela.webp")
	estrela.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	estrela.size = Vector2(52, 52); estrela.position = Vector2(362, 29); estrela.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(estrela)
	lbl.pl = _num(Vector2(418, 55), 38)
	lbl.carga = _num(Vector2(570, 55), 38)
	lbl.ronda = Estilo.etiqueta("", 36)
	lbl.ronda.size = Vector2(110, 44); lbl.ronda.position = Vector2(1523, 25); lbl.ronda.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(lbl.ronda)
	# botões do desenho
	_zona(Vector2(95, 85), 85, _abrir_pausa)
	_zona(Vector2(152, 875), 54, _abrir_intriga)
	_zona(Vector2(262, 875), 54, _abrir_frota)
	_zona(Vector2(377, 875), 54, _abrir_arquipelago)
	_zona(Vector2(1545, 810), 100, _navegar)
	# ordens escolhidas e dica
	fichas = HBoxContainer.new()
	fichas.alignment = BoxContainer.ALIGNMENT_CENTER
	fichas.add_theme_constant_override("separation", 12)
	fichas.size = Vector2(860, 70); fichas.position = Vector2(470, 814)
	palco.add_child(fichas)
	dica = Estilo.etiqueta("", 36)
	dica.size = Vector2(860, 48); dica.position = Vector2(470, 890); dica.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(dica)

func _num(pos: Vector2, tam: int) -> Label:
	var l := Estilo.etiqueta("", tam)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	l.size = Vector2(120, 44); l.position = pos - Vector2(0, 24); l.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(l)
	return l

func _zona(centro: Vector2, raio: float, acao: Callable) -> void:
	var b := Button.new()
	b.flat = true
	b.focus_mode = FOCUS_NONE
	b.size = Vector2(raio * 2, raio * 2); b.position = centro - Vector2(raio, raio)
	var vazio := StyleBoxEmpty.new()
	for e in ["normal", "hover", "pressed", "focus"]: b.add_theme_stylebox_override(e, vazio)
	b.pressed.connect(acao)
	palco.add_child(b)

func _ajustar() -> void:
	Estilo.ajustar(palco, get_viewport_rect().size, REF)

# ---------- estado visível ----------
func _eu() -> Dictionary: return Mo.jog(s, EU)

func _atualizar() -> void:
	var eu := _eu()
	lbl.moedas.text = str(eu.dinheiro) if not eu.divida else "%d (−%d)" % [eu.dinheiro, eu.divida]
	lbl.pl.text = "%d" % Mo.pontuacao(s, eu).total
	var c := 0
	var cap := 0
	for n in Mo.navios_de(s, EU):
		c += Mo.soma_carga(n.carga); cap += n.capacidade
	lbl.carga.text = "%d/%d" % [c, cap]
	lbl.ronda.text = "%d/%d" % [s.ronda, s.rondasTotal]
	var lid := Mo.lideres(s)
	for p in D.PORTOS:
		var l: Label = lbl["porto_" + p]
		l.add_theme_color_override("font_color", Estilo.OURO if lid[p] == EU else Estilo.CREME)
	_colocar_navios(false)
	_atualizar_fichas()
	rotas.queue_redraw()

func _pos_navios() -> Dictionary:
	var por_porto := {}
	for n in s.navios:
		if not por_porto.has(n.porto): por_porto[n.porto] = []
		por_porto[n.porto].append(n.id)
	var r := {}
	for p in por_porto:
		var l: Array = por_porto[p]
		for i in l.size():
			var col := i % 4
			var linha := i / 4
			var na_linha := mini(4, l.size() - linha * 4)
			r[l[i]] = ANCORA[p] + Vector2((col - (na_linha - 1) / 2.0) * 84, linha * 62)
	return r

func _cor(dono: String) -> Color:
	var comp = Mo.jog(s, dono).companhia
	for c in D.COMPANHIAS:
		if c.id == comp: return Color(c.cor)
	return Color.WHITE

func _direcao(v: Vector2) -> String:
	if v.length() < 1: return "se"
	var ang := fposmod(rad_to_deg(atan2(v.y, v.x)) + 22.5, 360.0)
	return ["e", "se", "s", "so", "o", "no", "n", "ne"][int(ang / 45.0)]

func _colocar_navios(animar: bool) -> void:
	var pos := _pos_navios()
	for id in nos_navio.keys():
		if not pos.has(id):
			nos_navio[id].queue_free(); nos_navio.erase(id)
	var tw: Tween = null
	for n in s.navios:
		var no: Control
		if not nos_navio.has(n.id):
			no = Control.new()
			no.size = Vector2(120, 120)
			no.mouse_filter = MOUSE_FILTER_IGNORE
			no.set_meta("id", n.id)
			no.draw.connect(_desenhar_base.bind(no))
			var t := TextureRect.new()
			t.name = "t"
			t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			t.size = Vector2(176, 176); t.position = Vector2(-28, -24); t.mouse_filter = MOUSE_FILTER_IGNORE
			no.add_child(t)
			camada_navios.add_child(no)
			nos_navio[n.id] = no
			no.position = pos[n.id] - Vector2(60, 70)
		no = nos_navio[n.id]
		var alvo: Vector2 = pos[n.id] - Vector2(60, 70)
		var dir := "se"
		if animar and no.position.distance_to(alvo) > 2:
			dir = _direcao(alvo - no.position)
			if tw == null: tw = create_tween().set_parallel(true)
			tw.tween_property(no, "position", alvo, 1.8).set_trans(Tween.TRANS_SINE)
		else:
			no.position = alvo
		var ficheiro := "res://arte/navios/%s_%s.webp" % [n.tipo, dir]
		if n.incapacitado and not animar: ficheiro = "res://arte/navios/%s_se_avaria.webp" % n.tipo
		no.get_node("t").texture = load(ficheiro)
		no.queue_redraw()
	if tw: await tw.finished

func _desenhar_base(no: Control) -> void:
	var n = Mo.navio(s, no.get_meta("id"))
	if n == null: return
	var c := Vector2(60, 92)
	no.draw_set_transform(c, 0, Vector2(1, 0.45))
	if n.dono == EU:
		no.draw_arc(Vector2.ZERO, 54, 0, TAU, 40, Color("#ffe27a") if n.id == sel else Color(1, 0.89, 0.48, 0.55), 7 if n.id == sel else 4)
	no.draw_circle(Vector2.ZERO, 40, Color(_cor(n.dono), 0.85))
	no.draw_arc(Vector2.ZERO, 40, 0, TAU, 40, Color(0, 0, 0, 0.5), 3)
	no.draw_set_transform(Vector2.ZERO, 0, Vector2.ONE)

func _desenhar_rotas() -> void:
	for r in D.ROTAS: _pontilhado(ANCORA[r[0]], ANCORA[r[1]], Color(1, 1, 1, 0.2), 4)
	if s.fase != "planeamento": return
	var n = Mo.navio(s, sel) if sel != "" else null
	if n and not n.incapacitado:
		for v in Mo.vizinhos()[n.porto]:
			if plano.movimentos.get(n.id, n.porto) != v: rotas.draw_arc(ANCORA[v], 30, 0, TAU, 32, Color(1, 1, 1, 0.75), 4)
	for nid in plano.movimentos:
		var nv = Mo.navio(s, nid)
		var d: String = plano.movimentos[nid]
		if nv and d != nv.porto:
			_pontilhado(ANCORA[nv.porto], ANCORA[d], Color("#ffd84a"), 7)
			rotas.draw_arc(ANCORA[d], 30, 0, TAU, 32, Color("#ffd84a"), 6)

func _pontilhado(a: Vector2, b: Vector2, cor: Color, raio: float) -> void:
	var n := int(a.distance_to(b) / 26.0)
	for i in range(1, n): rotas.draw_circle(a.lerp(b, float(i) / n), raio, cor)

# ---------- toque no mapa ----------
func _toque_mapa(ev: InputEvent) -> void:
	if not (ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT): return
	if ocupado: return
	var p: Vector2 = ev.position
	var pos := _pos_navios()
	for id in pos:
		if p.distance_to(pos[id]) < 55:
			var n = Mo.navio(s, id)
			if n.dono == EU:
				sel = id; _fechar_painel(); _atualizar(); _dica_planeamento()
			else:
				_abrir_porto(n.porto)
			return
	var melhor := ""
	var dist := 150.0
	for porto in D.PORTOS:
		var d := minf(p.distance_to(ILHA[porto]), minf(p.distance_to(ANCORA[porto]), p.distance_to(ETIQUETA[porto])))
		if d < dist:
			dist = d; melhor = porto
	if melhor == "":
		_fechar_painel(); return
	_tocar_porto(melhor)

func _tocar_porto(porto: String) -> void:
	var n = Mo.navio(s, sel) if sel != "" else null
	if s.fase == "planeamento" and n and not n.incapacitado and (porto == n.porto or porto in Mo.vizinhos()[n.porto]):
		if plano.movimentos.get(n.id, n.porto) != porto:
			plano.movimentos[n.id] = porto
			plano.acoes = plano.acoes.filter(func(a): return a.get("navio") != n.id)
	_atualizar()
	_abrir_porto(porto)

# ---------- fases ----------
func _entrar_fase() -> void:
	_atualizar()
	match s.fase:
		"acontecimento": _mostrar_acontecimento()
		"planeamento": _iniciar_planeamento()
		"terminado": _mostrar_final()
		_:
			# estado guardado a meio de uma fase que não se retoma: recomeça o planeamento
			Mo.abrir_planeamento(s); _iniciar_planeamento()

func _mostrar_acontecimento() -> void:
	ocupado = true
	dica.text = ""
	var cx := _abrir_painel("Ronda %d de %d" % [s.ronda, s.rondasTotal], Rect2(336, 170, 1000, 0), true, false)
	var linha := HBoxContainer.new()
	linha.add_theme_constant_override("separation", 24)
	var ic := TextureRect.new()
	var caminho := "res://arte/icones/%s.webp" % s.acontecimento.arte
	if ResourceLoader.exists(caminho): ic.texture = load(caminho)
	ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	ic.custom_minimum_size = Vector2(130, 130)
	linha.add_child(ic)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = SIZE_EXPAND_FILL
	col.add_child(_t(s.acontecimento.nome, 40, true))
	col.add_child(_t(s.acontecimento.desc, 30))
	linha.add_child(col)
	cx.add_child(linha)
	var b := Estilo.botao("Continuar")
	b.pressed.connect(_negociar)
	cx.add_child(b)

func _negociar() -> void:
	_fechar_painel()
	Mo.abrir_negociacao(s)
	for k in 2:
		for j in s.jogadores:
			if j.bot: B.negociar_bot(s, j.id)
	_proxima_proposta()

func _proxima_proposta() -> void:
	_fechar_painel()
	var a = null
	for x in s.acordos:
		if x.para == EU and x.estado == "pendente":
			a = x; break
	if a == null:
		Mo.abrir_planeamento(s)
		Guardar.gravar(s)
		_iniciar_planeamento()
		return
	ocupado = true
	var cx := _abrir_painel("Proposta de %s" % Mo.nome_j(s, a.de), Rect2(386, 300, 900, 0), false, false)
	var extra := _fundo("res://arte/ecras/07-diplomacia.webp")
	_ensinar("acordo", "Um rival propõe um acordo. Com um pacto de paz não se podem atacar nesta ronda.")
	if a.texto: cx.add_child(_t("“%s”" % a.texto, 26))
	cx.add_child(_t("Oferece: %s" % _lado(a.dar), 30, true))
	cx.add_child(_t("Pede: %s" % _lado(a.receber), 30, true))
	if a.pacto: cx.add_child(_t("Inclui um pacto de não agressão nesta ronda.", 26))
	# os três botões são os do desenho
	var aceitar := func():
		var e := Mo.responder_acordo(s, EU, a.id, true)
		if e != "":
			Mo.responder_acordo(s, EU, a.id, false); _aviso(e)
		_atualizar(); _proxima_proposta()
	var recusar := func():
		Mo.responder_acordo(s, EU, a.id, false); _proxima_proposta()
	_botao_desenho(extra, Rect2(160, 790, 420, 130), "Recusar", recusar)
	_botao_desenho(extra, Rect2(600, 790, 470, 130), "Negociar", func():
		Mo.responder_acordo(s, EU, a.id, false)
		_propor(a.de, _proxima_proposta))
	_botao_desenho(extra, Rect2(1090, 790, 420, 130), "Aceitar", aceitar)

# Construtor de propostas: moedas para cada lado e pacto de paz. O rival responde logo.
var prop := {"dou": 0, "peco": 0, "pacto": true}
func _propor(alvo: String, depois: Callable) -> void:
	var nome := Mo.nome_j(s, alvo)
	var cx := _abrir_painel("Acordo com %s" % nome, Rect2(386, 150, 900, 0), true, false)
	for lado in [["dou", "Dou"], ["peco", "Peço"]]:
		var linha := HBoxContainer.new()
		linha.add_theme_constant_override("separation", 14)
		var txt := _t("%s: %s" % [lado[1], "1 moeda" if prop[lado[0]] == 1 else "%d moedas" % prop[lado[0]]], 32, true)
		txt.size_flags_horizontal = SIZE_EXPAND_FILL
		linha.add_child(txt)
		for passo in [-1, 1]:
			var bq := _botao_linha("−" if passo < 0 else "+", false, false)
			bq.custom_minimum_size = Vector2(110, 92)
			bq.alignment = HORIZONTAL_ALIGNMENT_CENTER
			bq.pressed.connect(func():
				prop[lado[0]] = clampi(prop[lado[0]] + passo, 0, 20); _propor(alvo, depois))
			linha.add_child(bq)
		cx.add_child(linha)
	var bp := _botao_linha("Pacto de paz nesta ronda: " + ("sim" if prop.pacto else "não"), prop.pacto, false)
	bp.pressed.connect(func(): prop.pacto = not prop.pacto; _propor(alvo, depois))
	cx.add_child(bp)
	var fim := HBoxContainer.new()
	fim.alignment = BoxContainer.ALIGNMENT_CENTER
	fim.add_theme_constant_override("separation", 24)
	var nao := Estilo.botao("Cancelar", 38, 340)
	nao.pressed.connect(func(): depois.call())
	var sim := Estilo.botao("Propor", 38, 340)
	sim.pressed.connect(func():
		var r := Mo.propor_acordo(s, EU, {"para": alvo, "pacto": prop.pacto, "dar": {"moedas": prop.dou}, "receber": {"moedas": prop.peco}})
		if r.has("erro"):
			_aviso(r.erro); return
		B.responder_pendentes(s, alvo)
		_aviso(("%s aceitou o acordo." % nome) if r.acordo.estado == "aceite" else ("%s recusou." % nome))
		prop = {"dou": 0, "peco": 0, "pacto": true}
		_atualizar()
		depois.call())
	fim.add_child(nao); fim.add_child(sim)
	cx.add_child(fim)

func _botao_desenho(pai: Control, zona: Rect2, nome: String, acao: Callable) -> void:
	var b := Button.new()
	b.text = nome
	b.flat = true
	b.focus_mode = FOCUS_NONE
	b.position = zona.position; b.size = zona.size
	b.add_theme_color_override("font_color", Color(0, 0, 0, 0))
	b.add_theme_color_override("font_hover_color", Color(0, 0, 0, 0))
	b.add_theme_color_override("font_pressed_color", Color(0, 0, 0, 0))
	var vazio := StyleBoxEmpty.new()
	var toque := StyleBoxFlat.new()
	toque.bg_color = Color(1, 1, 1, 0.25); toque.set_corner_radius_all(40)
	for e in ["normal", "hover", "focus"]: b.add_theme_stylebox_override(e, vazio)
	b.add_theme_stylebox_override("pressed", toque)
	b.pressed.connect(acao)
	b.mouse_filter = MOUSE_FILTER_STOP
	pai.add_child(b)

func _lado(l: Dictionary) -> String:
	var p := []
	if l.moedas: p.append("1 moeda" if l.moedas == 1 else "%d moedas" % l.moedas)
	for m in l.carga: p.append("%d %s" % [l.carga[m], Mo.nome_m(m)])
	if l.get("licenca"): p.append("licença em %s" % Mo.nome_p(l.licenca))
	return ", ".join(p) if p.size() else "nada"

func _iniciar_planeamento() -> void:
	ocupado = false
	plano = {"movimentos": {}, "acoes": []}
	qtds = {}
	sel = ""
	for n in Mo.navios_de(s, EU):
		if not n.incapacitado and sel == "": sel = n.id
	_atualizar()
	_dica_planeamento()
	_ensinar("mapa", "Este é o teu navio. Toca num porto com anel dourado: ficas onde estás ou vais para um porto vizinho.")

func _dica_planeamento() -> void:
	if s.fase != "planeamento": return
	if sel == "":
		dica.text = "Navio a recuperar: toca em Navegar."
	elif plano.acoes.is_empty() and plano.movimentos.is_empty():
		dica.text = "Toca num porto com anel para ir para lá."
	elif plano.acoes.size() < 2:
		dica.text = "Escolhe até 2 ações e toca em Navegar."
	else:
		dica.text = "Ordens prontas. Toca em Navegar."

func _atualizar_fichas() -> void:
	for c in fichas.get_children(): c.queue_free()
	if s.fase != "planeamento": return
	for a in plano.acoes:
		var b := Estilo.botao(Estilo.limpo(Mo.descrever_acao(s, a)) + "  ×", 28, 0)
		b.custom_minimum_size = Vector2(0, 68)
		b.pressed.connect(func():
			plano.acoes.erase(a); _atualizar(); _dica_planeamento()
			if painel_porto != "": _abrir_porto(painel_porto))
		fichas.add_child(b)

func _navegar() -> void:
	if ocupado or s.fase != "planeamento": return
	ocupado = true
	_fechar_painel()
	dica.text = ""
	var acoes: Array = Mo.ordenar(plano.acoes, func(a, b): return PESO.get(a.tipo, 5) - PESO.get(b.tipo, 5))
	for j in s.jogadores:
		if j.bot: Mo.submeter_ordens(s, j.id, B.jogar_planeamento_bot(s, j.id))
	var e := Mo.submeter_ordens(s, EU, {"movimentos": plano.movimentos, "acoes": acoes, "armazem": []})
	if e != "":
		_aviso(e); ocupado = false; return
	Mo.fechar_planeamento(s)
	plano = {"movimentos": {}, "acoes": []}
	_atualizar_fichas(); rotas.queue_redraw()
	await _colocar_navios(true)
	if Mo.precisa_combate(s):
		Mo.abrir_combate(s)
		for c in s.combates:
			if c.atacante != EU: Mo.escolher_manobra(s, c.atacante, c.id, B.manobra_bot(s, c.atacante, c))
			if c.defensor != EU: Mo.escolher_manobra(s, c.defensor, c.id, B.manobra_bot(s, c.defensor, c))
	_proximo_combate()

func _proximo_combate() -> void:
	_fechar_painel()
	var c = null
	for x in s.combates:
		if x.resultado == null and (x.atacante == EU or x.defensor == EU) and x.escolhas.get("a" if x.atacante == EU else "d") == null:
			c = x; break
	if c == null:
		Mo.resolver(s)
		await _colocar_navios(true)
		_atualizar()
		_mostrar_resolucao()
		return
	var atac: bool = c.atacante == EU
	var rival: String = Mo.nome_j(s, c.defensor) if atac else ("um navio sem bandeira" if c.anonimo else Mo.nome_j(s, c.atacante))
	var cx := _abrir_painel(("Atacas %s" % rival) if atac else ("És atacado por %s" % rival), Rect2(136, 548, 1400, 0), false, false)
	var extra := _fundo("res://arte/ecras/06-combate.webp")
	_ensinar("combate", "Escolhe em segredo. Bombardear tira casco, Abordar rouba carga, Manobrar defende e Retirar foge.")
	var meu = Mo.navio(s, c.navioA if atac else c.navioD)
	var outro = Mo.navio(s, c.navioD if atac else c.navioA)
	_placa_navio(extra, Vector2(226, 40), meu)
	_placa_navio(extra, Vector2(1106, 40), outro)
	cx.add_child(_t("Escolhe a manobra em segredo:", 26))
	var grelha := HBoxContainer.new()
	grelha.add_theme_constant_override("separation", 16)
	for m in D.MANOBRAS:
		var col := VBoxContainer.new()
		col.size_flags_horizontal = SIZE_EXPAND_FILL
		var b := Estilo.botao(D.MANOBRAS[m].nome, 36, 320)
		b.pressed.connect(func():
			Mo.escolher_manobra(s, EU, c.id, m); _proximo_combate())
		col.add_child(b)
		var d := _t(D.MANOBRAS[m].desc, 20)
		d.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		d.custom_minimum_size = Vector2(320, 0)
		col.add_child(d)
		grelha.add_child(col)
	cx.add_child(grelha)

# Ilustração de referência por trás do painel aberto; devolve a camada para pôr números por cima.
func _fundo(caminho: String) -> Control:
	var fundo := TextureRect.new()
	fundo.texture = load(caminho)
	fundo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	fundo.size = REF
	fundo.mouse_filter = MOUSE_FILTER_STOP
	painel.add_child(fundo)
	painel.move_child(fundo, 0)
	var extra := Control.new()
	extra.size = REF
	extra.mouse_filter = MOUSE_FILTER_IGNORE
	painel.add_child(extra)
	painel.move_child(extra, 1)
	return extra

# Tapa a barra de vida do desenho com os valores reais do navio.
func _placa_navio(extra: Control, pos: Vector2, n: Dictionary) -> void:
	var cx := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#4a2816"); sb.border_color = Color("#c98a2b")
	sb.set_border_width_all(4); sb.set_corner_radius_all(18); sb.set_content_margin_all(8)
	cx.add_theme_stylebox_override("panel", sb)
	cx.position = pos; cx.custom_minimum_size = Vector2(340, 84)
	cx.add_child(Estilo.etiqueta("Casco %d/%d · Canhões %d\nTripulação %d" % [n.casco, n.cascoMax, n.artilharia, n.tripulacao], 30))
	extra.add_child(cx)

func _mostrar_resolucao() -> void:
	var cx := _abrir_painel("Fim da ronda %d" % s.ronda, Rect2(236, 50, 1200, 800), true, false)
	_ensinar("pontos", "Ganha quem tiver mais Pontos de Legado ao fim de %d rondas: moedas, influência nos portos, contratos e a missão secreta (nas espadas do mapa)." % s.rondasTotal)
	var meus: Array = s.resumo.acoes.get(EU, [])
	if meus.is_empty(): cx.add_child(_t("Não deste ordens nesta ronda.", 28))
	for a in meus: cx.add_child(_t(("" if a.ok else "%s — " % a.texto) + str(a.resultado), 28, false, Estilo.TINTA if a.ok else Color("#9c1c1c")))
	var outros := []
	for e in s.registo:
		if e.ronda == s.ronda and e.tipo in ["combate", "contrato", "descoberta", "perigo", "acordo"]: outros.append(e.texto)
	if outros.size():
		cx.add_child(_t("No arquipélago", 32, true))
		for t in outros: cx.add_child(_t("• " + t, 25))
	var ultima: bool = s.ronda >= s.rondasTotal
	var b := Estilo.botao("Ver resultado final" if ultima else "Próxima ronda", 36, 460)
	b.pressed.connect(func():
		_fechar_painel()
		Mo.fim_ronda(s)
		Guardar.gravar(s)
		_entrar_fase())
	painel.get_node("m/v").add_child(b)

func _mostrar_final() -> void:
	ocupado = true
	dica.text = ""
	var cx := _abrir_painel("Fim da partida", Rect2(236, 50, 1200, 800), true, false)
	for l in s.resultado:
		var p: Dictionary = l.pontos
		cx.add_child(_t("%dº  %s — %d PL%s" % [l.posicao, l.nome, p.total, "  (tu)" if l.id == EU else ""], 34, true, Color("#8a4b00") if l.posicao == 1 else Estilo.TINTA))
		cx.add_child(_t("Prestígio %d · Entrepostos %d · Política %d · Missão %d · Dinheiro %d · Descobertas %d · Contratos %d\nMissão: %s %s" % [p.prestigio, p.entrepostos, p.politica, p.missao, p.dinheiro, p.descobertas, p.contratos, D.MISSOES[l.missao].nome, "(cumprida)" if l.missaoOk else "(por cumprir)"], 23))
	var b := Estilo.botao("Menu", 36, 360)
	b.pressed.connect(func():
		Guardar.apagar()
		get_tree().change_scene_to_file("res://cenas/menu.tscn"))
	painel.get_node("m/v").add_child(b)

# ---------- painel do porto ----------
func _chave(a: Dictionary) -> String:
	return "%s|%s|%s|%s|%s|%s|%s|%s" % [a.tipo, a.get("navio", ""), a.get("merc", ""), a.get("local", ""), a.get("contrato", ""), a.get("melhoria", ""), a.get("alvoNavio", ""), a.get("alvo", "")]

func _planeada(a: Dictionary) -> Variant:
	var k := _chave(a)
	for x in plano.acoes:
		if _chave(x) == k: return x
	return null

func _saldo_planeado() -> int:
	# moedas disponíveis contando com o que já está planeado (custos e vendas)
	var v: int = _eu().dinheiro
	for a in plano.acoes: v += int(a.get("_saldo", 0))
	return v

# Ações possíveis para o navio n quando chegar ao porto p.
func _opcoes(n: Dictionary, p: String) -> Array:
	var eu := _eu()
	var r := []
	var porto: Dictionary = D.PORTOS[p]
	for id in s.contratosVisiveis:
		var c = Mo.contrato_def(id)
		if c.porto != p: continue
		var tem := int(n.carga.get(c.mercadoria, 0)) + int(eu.armazens.get(p, {}).get(c.mercadoria, 0))
		r.append({"a": {"tipo": "contrato", "navio": n.id, "contrato": id}, "t": "Cumprir contrato: %d %s" % [c.qtd, Mo.nome_m(c.mercadoria)], "d": "+%d moedas%s" % [c.moedas, (" e +%d prestígio" % c.prestigio) if c.prestigio else ""], "saldo": c.moedas, "falta": "" if tem >= c.qtd else "tens %d de %d" % [tem, c.qtd]})
	for m in n.carga:
		var q: int = n.carga[m]
		if m in porto.procura:
			var mx := mini(mini(q, 3), Mo.procura_restante(s, p, m))
			var preco := Mo.preco_venda(s, p, m)
			r.append({"a": {"tipo": "vender", "navio": n.id, "merc": m}, "t": "Vender %s" % Mo.nome_m(m), "preco": preco, "max": mx, "falta": "" if mx > 0 else "procura esgotada"})
		elif eu.efeitos.get("contrabandista") and porto.produz != m:
			r.append({"a": {"tipo": "vender", "navio": n.id, "merc": m, "clandestina": true}, "t": "Venda clandestina de %s" % Mo.nome_m(m), "preco": D.MERCADORIAS[m].procura, "max": mini(q, 3), "falta": ""})
	var prod: String = porto.produz
	var livre: int = n.capacidade - Mo.soma_carga(n.carga)
	for a in plano.acoes:
		if a.tipo in ["vender", "contrato"] and a.get("navio") == n.id: livre += int(a.get("qtd", 0)) if a.tipo == "vender" else int(Mo.contrato_def(a.contrato).qtd)
	var pc: int = D.MERCADORIAS[prod].origem
	var mxc := mini(mini(3, livre), s.mercado[p].stock)
	r.append({"a": {"tipo": "comprar", "navio": n.id, "merc": prod}, "t": "Comprar %s" % Mo.nome_m(prod), "preco": -pc, "max": mxc, "falta": "" if mxc > 0 else ("sem stock" if s.mercado[p].stock <= 0 else "porão cheio")})
	if eu.influencia[p] < D.LIMITES.influencia:
		var ci := maxi(0, D.CUSTOS.influenciar - (1 if eu.efeitos.get("contacto") else 0))
		r.append({"a": {"tipo": "influenciar", "navio": n.id}, "t": "Influenciar (tens %d de 3)" % eu.influencia[p], "d": "−%d moedas" % ci, "saldo": -ci, "falta": ""})
	if not (p in eu.entrepostos) and eu.entrepostos.size() < D.LIMITES.entrepostos:
		var pode: bool = eu.influencia[p] >= 1 or p in eu.licencas or plano.acoes.any(func(a): return a.tipo == "influenciar" and a.get("navio") == n.id)
		r.append({"a": {"tipo": "investir", "navio": n.id}, "t": "Construir entreposto", "d": "−%d moedas · vale 2 PL" % D.CUSTOS.entreposto, "saldo": -D.CUSTOS.entreposto, "falta": "" if pode else "precisas de 1 influência aqui"})
	for d in D.DESCOBERTAS:
		var def: Dictionary = D.DESCOBERTAS[d]
		if def.porto != p or s.descobertas[d].exploradaPor != null: continue
		var req: Dictionary = def.requisito
		var falta := ""
		var custo := []
		if req.get("pista"):
			custo.append("1 pista")
			if eu.pistas < req.pista: falta = "precisas de uma pista"
		if req.get("mercadoria"):
			custo.append("1 " + Mo.nome_m(req.mercadoria))
			if int(n.carga.get(req.mercadoria, 0)) <= 0: falta = "leva 1 %s" % Mo.nome_m(req.mercadoria)
		if req.get("moedas"): custo.append("%d moedas" % req.moedas)
		var premio: String = def.desc if (not def.misterio or d in eu.segredosVistos) else "recompensa misteriosa"
		r.append({"a": {"tipo": "explorar", "navio": n.id, "local": d}, "t": "Explorar %s" % def.nome, "d": "%s · %s" % [("custa " + ", ".join(custo)) if custo.size() else "grátis", premio], "saldo": -int(req.get("moedas", 0)), "falta": falta})
	if n.casco < n.cascoMax:
		var cr: int = 1 if p == "BF" else D.CUSTOS.reparar
		r.append({"a": {"tipo": "reparar", "navio": n.id}, "t": "Reparar casco (%d de %d)" % [n.casco, n.cascoMax], "d": "−%d moedas" % cr, "saldo": -cr, "falta": "", "sala": "estaleiro"})
	for alvo in s.navios:
		if alvo.dono == EU or alvo.incapacitado or alvo.porto != p: continue
		r.append({"a": {"tipo": "atacar", "navio": n.id, "alvoNavio": alvo.id}, "t": "Atacar %s" % Mo.nome_j(s, alvo.dono), "d": "só resulta se ele ficar neste porto", "saldo": 0, "falta": "há um pacto" if Mo._tem_pacto(s, EU, alvo.dono) else ""})
	var lim := {"navio": Mo.navios_de(s, EU).size() < D.LIMITES.navios, "artilharia": n.artilharia < D.LIMITES.artilharia, "casco": n.cascoMax < D.LIMITES.cascoMax, "tripulacao": n.tripulacao < D.LIMITES.tripulacao, "porao": n.capacidade < D.LIMITES.carga}
	for m in D.CUSTOS.recrutar:
		if not lim[m]: continue
		var def: Dictionary = D.CUSTOS.recrutar[m]
		var cu: int = def.custo - (1 if p == "BF" and m != "tripulacao" else 0)
		r.append({"a": {"tipo": "recrutar", "navio": n.id, "melhoria": m}, "t": def.nome, "d": "−%d moedas · %s" % [cu, def.desc], "saldo": -cu, "falta": "", "sala": "estaleiro"})
	return r

func _abrir_porto(p: String) -> void:
	var porto: Dictionary = D.PORTOS[p]
	var esquerda: bool = ILHA[p].x > 836
	var nv = Mo.navio(s, sel) if sel != "" else null
	# com o navio a caminho deste porto abre o ecrã ilustrado do porto; senão, só um painel sobre o mapa
	var dentro: bool = s.fase == "planeamento" and nv != null and plano.movimentos.get(nv.id, nv.porto) == p
	if not dentro: sala_porto = ""
	var est: bool = sala_porto == "estaleiro"
	var cx := _abrir_painel(nv.nome if est else porto.nome, Rect2(960, 236, 690, 690) if est else (Rect2(750, 20, 900, 900) if dentro else (Rect2(24, 96, 930, 722) if esquerda else Rect2(718, 90, 930, 624))), false, not est)
	painel_porto = p
	if est:
		var extra := _fundo("res://arte/ecras/05-estaleiro.webp")
		_ensinar("estaleiro", "Aqui melhoras o navio: canhões, casco, tripulação ou porão. Cada melhoria gasta uma das 2 ações.")
		var volta := Estilo.botao("Porto", 40, 250)
		volta.position = Vector2(24, 24)
		volta.pressed.connect(func(): sala_porto = ""; _abrir_porto(p))
		extra.add_child(volta)
		var moedas := Estilo.etiqueta("%d moedas" % _saldo_planeado(), 44)
		moedas.size = Vector2(360, 60); moedas.position = Vector2(300, 44)
		extra.add_child(moedas)
		cx.add_child(_t("Casco %d/%d · Canhões %d · Tripulação %d · Porão %d" % [nv.casco, nv.cascoMax, nv.artilharia, nv.tripulacao, nv.capacidade], 22))
		var lista := _opcoes(nv, p).filter(func(o): return o.get("sala") == "estaleiro")
		if lista.is_empty(): cx.add_child(_t("O navio já tem tudo no máximo.", 26))
		for o in lista: cx.add_child(_linha_acao(o, p))
		return
	if dentro:
		_fundo_porto()
		if plano.acoes.is_empty(): _ensinar("porto", "Escolhe até 2 ações. O básico: compra barato aqui e vende caro noutro porto.")
		else: _ensinar("navegar", "Quando acabares, toca em Mapa e depois na bússola Navegar. Todos os navios se movem ao mesmo tempo.")
	var eu := _eu()
	var procura := []
	for m in porto.procura:
		var rest := Mo.procura_restante(s, p, m)
		procura.append("%s %d%s" % [Mo.nome_m(m), Mo.preco_venda(s, p, m), "" if rest >= 4 else " (×%d)" % rest])
	var mercado := func():
		cx.add_child(_t("%s · vende %s a %d (há %d)" % [porto.tipo, Mo.nome_m(porto.produz), D.MERCADORIAS[porto.produz].origem, s.mercado[p].stock], 25, true))
		cx.add_child(_t("Compra: " + " · ".join(procura), 25))
	var n = Mo.navio(s, sel) if sel != "" else null
	if not (s.fase == "planeamento" and n != null and plano.movimentos.get(n.id, n.porto) == p): mercado.call()
	if s.fase != "planeamento" or n == null:
		_info_porto(cx, p); return
	var dest: String = plano.movimentos.get(n.id, n.porto)
	if dest != p:
		cx.add_child(_t("O teu navio não vai para aqui nesta ronda (só alcança portos vizinhos)." if not (p == n.porto or p in Mo.vizinhos()[n.porto]) else "Toca outra vez na ilha para vir para aqui.", 24))
		_info_porto(cx, p)
		return
	cx.add_child(_t("Ações de %s (%d de 2 escolhidas)" % [n.nome, plano.acoes.size()], 27, true))
	# primeiro o que se pode fazer agora; o que está bloqueado fica no fim
	var todas := _opcoes(n, p)
	var ops := todas.filter(func(o): return o.get("sala") != "estaleiro")
	var livres := []; var presas := []
	for o in ops:
		var custo: int = int(o.preco) if o.has("max") else int(o.get("saldo", 0))
		if _planeada(o.a) != null or (o.falta == "" and not (custo < 0 and -custo > _saldo_planeado())): livres.append(o)
		else: presas.append(o)
	for o in livres + presas: cx.add_child(_linha_acao(o, p))
	if todas.size() > ops.size():
		var be := Estilo.botao("Estaleiro: melhorar o navio", 34, 600)
		be.pressed.connect(func(): sala_porto = "estaleiro"; _abrir_porto(p))
		cx.add_child(be)
	mercado.call()
	_info_porto(cx, p)

func _fundo_porto() -> void:
	var extra := _fundo("res://arte/ecras/porto-jogo.webp")
	# barra do desenho: moedas que sobram depois das ações escolhidas, e porão
	var c := 0; var cap := 0
	for n in Mo.navios_de(s, EU):
		c += Mo.soma_carga(n.carga); cap += n.capacidade
	var moedas := Estilo.etiqueta(str(_saldo_planeado()), 40)
	moedas.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	moedas.size = Vector2(110, 48); moedas.position = Vector2(270, 30)
	extra.add_child(moedas)
	var porao := Estilo.etiqueta("Porão %d/%d" % [c, cap], 34)
	porao.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	porao.size = Vector2(170, 48); porao.position = Vector2(372, 33)
	extra.add_child(porao)
	var voltar := Estilo.botao("Mapa", 40, 250)
	voltar.position = Vector2(24, 176)
	voltar.pressed.connect(_fechar_painel)
	extra.add_child(voltar)

func _info_porto(cx: VBoxContainer, p: String) -> void:
	var lid = Mo.lideres(s)[p]
	var quem := []
	for j in s.jogadores:
		if j.influencia[p] > 0: quem.append("%s %d" % ["Tu" if j.id == EU else j.nome, j.influencia[p]])
	cx.add_child(_t("Influência: %s%s" % [", ".join(quem) if quem.size() else "ninguém", ("  ·  lidera " + ("tu" if lid == EU else Mo.nome_j(s, lid))) if lid else ""], 23))
	var aqui := []
	for nv in s.navios:
		if nv.porto == p and nv.dono != EU: aqui.append(Mo.nome_j(s, nv.dono))
	if aqui.size(): cx.add_child(_t("Navios rivais aqui: " + ", ".join(aqui), 23))

func _linha_acao(o: Dictionary, p: String) -> Control:
	var a: Dictionary = o.a
	var k := _chave(a)
	var feita = _planeada(a)
	var com_qtd: bool = o.has("max")
	var q := 0
	if com_qtd:
		q = clampi(int(qtds.get(k, o.max)), 1, maxi(1, o.max))
		if feita: q = int(feita.qtd)
	var saldo: int = o.preco * q if com_qtd else int(o.get("saldo", 0))
	var texto: String = o.t
	if com_qtd: texto = "%s ×%d  (%s%d moedas)" % [o.t, q, "+" if saldo >= 0 else "−", absi(saldo)]
	elif o.get("d"): texto += "\n" + o.d
	var falta: String = o.falta
	if falta == "" and not feita and saldo < 0 and -saldo > _saldo_planeado(): falta = "faltam moedas"
	if falta != "": texto += "\n(" + falta + ")"
	var linha := HBoxContainer.new()
	linha.add_theme_constant_override("separation", 8)
	var b := _botao_linha(texto + ("\nEscolhida. Toca para tirar." if feita else ""), feita != null, falta != "" and not feita)
	b.size_flags_horizontal = SIZE_EXPAND_FILL
	b.pressed.connect(func():
		if feita: plano.acoes.erase(feita)
		elif falta != "": return
		elif plano.acoes.size() >= 2:
			_aviso("Só 2 ações por ronda. Tira uma primeiro."); return
		else:
			var nova: Dictionary = a.duplicate()
			if com_qtd: nova.qtd = q
			nova._saldo = saldo
			plano.acoes.append(nova)
		_atualizar(); _dica_planeamento(); _abrir_porto(p))
	linha.add_child(b)
	if com_qtd and not feita and o.max > 1:
		for passo in [-1, 1]:
			var bq := _botao_linha("−" if passo < 0 else "+", false, false)
			bq.custom_minimum_size = Vector2(92, 92)
			bq.alignment = HORIZONTAL_ALIGNMENT_CENTER
			bq.pressed.connect(func():
				qtds[k] = clampi(q + passo, 1, o.max); _abrir_porto(p))
			linha.add_child(bq)
	return linha

# ---------- painéis de informação ----------
func _abrir_pausa() -> void:
	if ocupado: return
	var cx := _abrir_painel("Pausa", Rect2(336, 200, 1000, 0), true, true)
	cx.add_child(_t("A partida fica guardada no início de cada ronda.", 28))
	var linha := HBoxContainer.new()
	linha.alignment = BoxContainer.ALIGNMENT_CENTER
	linha.add_theme_constant_override("separation", 20)
	var br := Estilo.botao("Regras", 34, 290)
	br.pressed.connect(_abrir_regras)
	var bd := Estilo.botao("Rever dicas", 34, 290)
	bd.pressed.connect(func():
		dicas_vistas = []; _gravar_dicas(); _fechar_painel(); _aviso("As dicas voltam a aparecer."))
	var b := Estilo.botao("Menu", 34, 290)
	b.pressed.connect(func(): get_tree().change_scene_to_file("res://cenas/menu.tscn"))
	linha.add_child(br); linha.add_child(bd); linha.add_child(b)
	cx.add_child(linha)

const REGRAS := [
	["Objetivo", "Ter mais Pontos de Legado (PL) no fim das rondas."],
	["Cada ronda", "1. Sai um acontecimento. 2. Os rivais podem propor acordos. 3. Escolhes o destino do navio e até 2 ações. 4. Todos navegam ao mesmo tempo. 5. Há combate se alguém atacar. 6. As ações acontecem e os preços mudam."],
	["Comércio", "Cada porto vende uma mercadoria barata e compra outras mais caro. Vender muito no mesmo sítio baixa o preço."],
	["Influência e entrepostos", "Influenciar um porto custa moedas e vale pontos a quem lidera. Com 1 de influência podes construir um entreposto, que vale 2 PL."],
	["Contratos", "Entregar a mercadoria pedida no porto certo dá moedas e, às vezes, prestígio."],
	["Combate", "Só atacas um navio que fique no mesmo porto. Cada um escolhe uma manobra em segredo e a combinação decide o resultado."],
	["Intriga", "Tens uma missão secreta e cartas. Joga-se uma carta por ronda. Espiar custa 1 moeda e uma ação."],
	["Acordos", "Um acordo registado por ronda: moedas e pacto de paz."]
]

func _abrir_regras() -> void:
	var cx := _abrir_painel("Regras", Rect2(186, 30, 1300, 880), true, true)
	for r in REGRAS:
		cx.add_child(_t(r[0], 30, true))
		cx.add_child(_t(r[1], 25))

# ---------- dicas da primeira partida ----------
const FICHEIRO_DICAS := "user://dicas.json"
var dicas_vistas := []
var balao: Control

func _carregar_dicas() -> void:
	if FileAccess.file_exists(FICHEIRO_DICAS):
		var v = JSON.parse_string(FileAccess.get_file_as_string(FICHEIRO_DICAS))
		if v is Array: dicas_vistas = v

func _gravar_dicas() -> void:
	var f := FileAccess.open(FICHEIRO_DICAS, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(dicas_vistas))

# Mostra uma dica uma única vez, num balão em baixo à esquerda (junto à mascote do desenho).
func _ensinar(id: String, texto: String) -> void:
	if id in dicas_vistas: return
	dicas_vistas.append(id)
	_gravar_dicas()
	if balao and is_instance_valid(balao): balao.queue_free()
	balao = PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#fffbe8"); sb.border_color = Color("#2f7d6b")
	sb.set_border_width_all(6); sb.set_corner_radius_all(28); sb.set_content_margin_all(20)
	sb.shadow_color = Color(0, 0, 0, 0.55); sb.shadow_size = 16
	balao.add_theme_stylebox_override("panel", sb)
	balao.position = Vector2(30, 470)
	balao.custom_minimum_size = Vector2(700, 0)
	balao.z_index = 40
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	var l := _t(texto, 26)
	l.custom_minimum_size = Vector2(660, 0)
	v.add_child(l)
	var ok := Estilo.botao("Percebi", 34, 300)
	ok.size_flags_horizontal = SIZE_SHRINK_END
	var este := balao
	ok.pressed.connect(func(): este.queue_free())
	v.add_child(ok)
	balao.add_child(v)
	palco.add_child(balao)

func _abrir_frota() -> void:
	if ocupado: return
	var cx := _abrir_painel("A tua frota", Rect2(24, 96, 930, 722), false, true)
	var eu := _eu()
	for n in Mo.navios_de(s, EU):
		cx.add_child(_t("%s em %s%s" % [n.nome, Mo.nome_p(n.porto), " (a recuperar)" if n.incapacitado else ""], 30, true))
		cx.add_child(_t("Casco %d/%d · Artilharia %d · Tripulação %d · Porão %d/%d" % [n.casco, n.cascoMax, n.artilharia, n.tripulacao, Mo.soma_carga(n.carga), n.capacidade], 25))
		var c := []
		for m in n.carga: c.append("%d %s" % [n.carga[m], Mo.nome_m(m)])
		cx.add_child(_t("Carga: " + (", ".join(c) if c.size() else "vazio"), 25))
	cx.add_child(_t("Companhia", 30, true))
	cx.add_child(_t("Moedas %d%s · Prestígio %d · Pistas %d" % [eu.dinheiro, (" (dívida %d)" % eu.divida) if eu.divida else "", eu.prestigio, eu.pistas], 25))
	cx.add_child(_t("Entrepostos: " + (", ".join(eu.entrepostos.map(func(p): return Mo.nome_p(p))) if eu.entrepostos.size() else "nenhum"), 25))
	if eu.artefactos.size(): cx.add_child(_t("Artefactos: " + ", ".join(eu.artefactos), 25))
	var p: Dictionary = Mo.pontuacao(s, eu)
	cx.add_child(_t("Pontos de Legado: %d" % p.total, 30, true))
	cx.add_child(_t("Prestígio %d · Entrepostos %d · Política %d · Missão %d · Dinheiro %d · Descobertas %d · Contratos %d" % [p.prestigio, p.entrepostos, p.politica, p.missao, p.dinheiro, p.descobertas, p.contratos], 23))

func _abrir_arquipelago() -> void:
	if ocupado: return
	var cx := _abrir_painel("Arquipélago", Rect2(24, 96, 930, 722), false, true)
	cx.add_child(_t("Contratos públicos", 30, true))
	for id in s.contratosVisiveis:
		var c = Mo.contrato_def(id)
		cx.add_child(_t("%d %s → %s: %d moedas%s" % [c.qtd, Mo.nome_m(c.mercadoria), Mo.nome_p(c.porto), c.moedas, (" +%d prestígio" % c.prestigio) if c.prestigio else ""], 25))
	cx.add_child(_t("Capitães (pontos à vista)", 30, true))
	var v: Dictionary = Mo.vista_publica(s)
	var js: Array = Mo.ordenar(v.jogadores, func(a, b): return b.pontosPublicos - a.pontosPublicos)
	for j in js:
		var onde := []
		for n in s.navios:
			if n.dono == j.id: onde.append(Mo.nome_p(n.porto))
		cx.add_child(_t("%s — %d PL · em %s" % ["Tu" if j.id == EU else j.nome, j.pontosPublicos, ", ".join(onde)], 25))
	cx.add_child(_t("Acontecimento: %s. %s" % [s.acontecimento.nome, s.acontecimento.desc], 23))

func _abrir_intriga() -> void:
	if ocupado: return
	var cx := _abrir_painel("Missão e intriga", Rect2(440, 20, 1210, 900), false, true)
	_fundo("res://arte/ecras/04-taberna.webp")
	_ensinar("taberna", "A missão secreta vale pontos no fim. Podes jogar uma carta por ronda e propor um acordo a um rival.")
	var eu := _eu()
	var m: Dictionary = D.MISSOES[eu.missao]
	cx.add_child(_t("Missão secreta: " + m.nome, 30, true))
	cx.add_child(_t(m.desc, 25))
	cx.add_child(_t("Progresso: " + Mo.missao_cumprida(s, eu).progresso, 24))
	cx.add_child(_t("Cartas de intriga" + (" (já jogaste uma nesta ronda)" if eu.cartaUsada else ""), 30, true))
	if eu.cartas.is_empty(): cx.add_child(_t("Não tens cartas.", 25))
	for carta in eu.cartas:
		var def: Dictionary = D.CARTAS[carta]
		var b := _botao_linha("%s\n%s" % [def.nome, def.desc], false, eu.cartaUsada or s.fase != "planeamento" or def.fase == "negociacao")
		b.pressed.connect(func(): _jogar_carta(carta))
		cx.add_child(b)
	if s.fase == "planeamento":
		cx.add_child(_t("Espiar um rival (1 moeda, gasta uma ação)", 30, true))
		for j in s.jogadores:
			if j.id == EU: continue
			var a := {"tipo": "espiar", "alvo": j.id}
			var feita = _planeada(a)
			var b := _botao_linha("Espiar " + j.nome + (" (escolhida)" if feita else ""), feita != null, false)
			b.pressed.connect(func():
				if feita: plano.acoes.erase(feita)
				elif plano.acoes.size() >= 2:
					_aviso("Só 2 ações por ronda. Tira uma primeiro."); return
				else:
					var nova := a.duplicate(); nova._saldo = -D.CUSTOS.espiar; plano.acoes.append(nova)
				_atualizar(); _dica_planeamento(); _abrir_intriga())
			cx.add_child(b)
	if s.fase == "planeamento":
		cx.add_child(_t("Propor um acordo", 30, true))
		var linha := HBoxContainer.new()
		linha.add_theme_constant_override("separation", 10)
		for j in s.jogadores:
			if j.id == EU: continue
			var b := _botao_linha(j.nome, false, false)
			b.size_flags_horizontal = SIZE_EXPAND_FILL
			b.alignment = HORIZONTAL_ALIGNMENT_CENTER
			b.pressed.connect(func(): _propor(j.id, _abrir_intriga))
			linha.add_child(b)
		cx.add_child(linha)
	if eu.intel.size():
		cx.add_child(_t("Informações", 30, true))
		for i in eu.intel: cx.add_child(_t(i.texto, 23))

func _jogar_carta(carta: String, alvo = null) -> void:
	var eu := _eu()
	var def: Dictionary = D.CARTAS[carta]
	if eu.cartaUsada or s.fase != "planeamento" or def.fase == "negociacao": return
	if alvo == null and def.alvo != "nenhum":
		var opcoes := []
		if def.alvo == "jogador":
			for j in s.jogadores:
				if j.id != EU: opcoes.append([j.id, j.nome])
		else:
			for n in Mo.navios_de(s, EU): opcoes.append([n.id, "%s em %s" % [n.nome, Mo.nome_p(n.porto)]])
		if opcoes.size() == 1: alvo = opcoes[0][0]
		else:
			var cx := _abrir_painel(def.nome, Rect2(336, 120, 1000, 0), true, true)
			cx.add_child(_t("Escolhe o alvo:", 28))
			for o in opcoes:
				var b := _botao_linha(o[1], false, false)
				b.pressed.connect(func(): _jogar_carta(carta, o[0]))
				cx.add_child(b)
			return
	var r := Mo.jogar_carta(s, EU, carta, alvo)
	_aviso(r.get("erro", r.get("msg", "")))
	_atualizar()
	_abrir_intriga()

# ---------- peças de interface ----------
func _abrir_painel(titulo: String, zona: Rect2, modal: bool, fechar: bool) -> VBoxContainer:
	_fechar_painel()
	painel = Control.new()
	painel.size = REF
	painel.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(painel)
	if modal:
		var veu := ColorRect.new()
		veu.color = Color(0.02, 0.06, 0.14, 0.6)
		veu.position = Vector2(-2000, -1000); veu.size = Vector2(5672, 2941)
		painel.add_child(veu)
	var moldura := PanelContainer.new()
	moldura.name = "m"
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#f6dfa6")
	sb.border_color = Color("#c98a2b")
	sb.set_border_width_all(6); sb.set_corner_radius_all(24); sb.set_content_margin_all(22)
	sb.shadow_color = Color(0, 0, 0, 0.5); sb.shadow_size = 14
	moldura.add_theme_stylebox_override("panel", sb)
	moldura.position = zona.position
	moldura.custom_minimum_size = Vector2(zona.size.x, zona.size.y)
	if zona.size.y > 0: moldura.size = zona.size
	painel.add_child(moldura)
	var v := VBoxContainer.new()
	v.name = "v"
	v.add_theme_constant_override("separation", 12)
	moldura.add_child(v)
	var topo := HBoxContainer.new()
	var t := Estilo.etiqueta(titulo, 52)
	t.size_flags_horizontal = SIZE_EXPAND_FILL
	topo.add_child(t)
	if fechar:
		var x := _botao_linha("×", false, false)
		x.custom_minimum_size = Vector2(92, 80)
		x.alignment = HORIZONTAL_ALIGNMENT_CENTER
		x.pressed.connect(_fechar_painel)
		topo.add_child(x)
	v.add_child(topo)
	var caixa := VBoxContainer.new()
	caixa.add_theme_constant_override("separation", 10)
	caixa.size_flags_horizontal = SIZE_EXPAND_FILL
	if zona.size.y > 0:
		var sc := ScrollContainer.new()
		sc.size_flags_vertical = SIZE_EXPAND_FILL
		sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		sc.add_child(caixa)
		v.add_child(sc)
	else:
		v.add_child(caixa)
	return caixa

func _fechar_painel() -> void:
	if painel and is_instance_valid(painel): painel.queue_free()
	painel = null
	painel_porto = ""

func _t(txt: String, tam := 28, forte := false, cor := Estilo.TINTA) -> Label:
	var l := Label.new()
	l.text = Estilo.limpo(txt)
	l.add_theme_font_override("font", Estilo.titulo() if forte else Estilo.texto())
	l.add_theme_font_size_override("font_size", int(tam * 1.5))
	l.add_theme_color_override("font_color", cor)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = SIZE_EXPAND_FILL
	return l

func _botao_linha(txt: String, escolhido: bool, apagado: bool) -> Button:
	var b := Button.new()
	b.text = Estilo.limpo(txt)
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	b.focus_mode = FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 92)
	b.add_theme_font_override("font", Estilo.texto())
	b.add_theme_font_size_override("font_size", 38)
	var cor_txt := Estilo.CREME if not apagado else Color(0.85, 0.8, 0.72)
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]: b.add_theme_color_override(c, cor_txt)
	var base := Color("#2f6b3a") if escolhido else (Color("#8a7a6c") if apagado else Color("#7a3418"))
	for e in ["normal", "hover", "pressed", "focus"]:
		var sb := StyleBoxFlat.new()
		sb.bg_color = base.darkened(0.2) if e == "pressed" else base
		sb.border_color = Color("#e8b04a") if not apagado else Color("#a89a84")
		sb.set_border_width_all(3); sb.set_corner_radius_all(14)
		sb.content_margin_left = 16; sb.content_margin_right = 16; sb.content_margin_top = 8; sb.content_margin_bottom = 8
		b.add_theme_stylebox_override(e, sb)
	return b

func _aviso(txt: String) -> void:
	if txt == "": return
	var l := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.1, 0.05, 0.02, 0.88); sb.border_color = Color("#c98a2b")
	sb.set_border_width_all(4); sb.set_corner_radius_all(22); sb.set_content_margin_all(16)
	l.add_theme_stylebox_override("panel", sb)
	var e := Estilo.etiqueta(Estilo.limpo(txt), 38, Color("#fff2c4"))
	e.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	e.custom_minimum_size = Vector2(1000, 0)
	l.add_child(e)
	l.position = Vector2(318, 110); l.mouse_filter = MOUSE_FILTER_IGNORE
	palco.add_child(l)
	var tw := create_tween()
	tw.tween_interval(3.0)
	tw.tween_property(l, "modulate:a", 0.0, 0.6)
	tw.tween_callback(l.queue_free)
