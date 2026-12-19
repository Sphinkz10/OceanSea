# Menu principal, feito sobre o ecrã de referência 01-Menu.
# A ilustração ocupa o ecrã inteiro; as três placas são botões reais colocados no sítio exato do desenho.
extends Control

const Mo = preload("res://regras/motor.gd")
const REF := Vector2(1672, 941) # tamanho do ecrã de referência
# Posição de cada placa no desenho original (x, y).
const PLACAS := {
	"continuar": Vector2(878, 378),
	"nova": Vector2(878, 540),
	"opcoes": Vector2(895, 682),
}

var palco: Control          # área 16:9 com as coordenadas do desenho
var botoes := {}
var painel: Control
var adversarios := 3
var codigo_escrito := ""
var nome_escrito := ""
var relogio := true
var rede: Rede

func _ready() -> void:
	var fundo := TextureRect.new()
	fundo.texture = load("res://arte/ecras/01-menu-fundo.webp")
	fundo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	fundo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	fundo.set_anchors_preset(PRESET_FULL_RECT)
	add_child(fundo)

	palco = Control.new()
	palco.size = REF
	add_child(palco)
	var arte := TextureRect.new()
	arte.texture = load("res://arte/ecras/01-menu.webp")
	arte.size = REF
	arte.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	palco.add_child(arte)

	for nome in PLACAS:
		var b := Estilo.placa(load("res://arte/menu/placa_%s.png" % nome))
		b.position = PLACAS[nome]
		palco.add_child(b)
		botoes[nome] = b
	botoes.continuar.pressed.connect(_continuar)
	botoes.nova.pressed.connect(_abrir_nova)
	botoes.opcoes.pressed.connect(_abrir_opcoes)

	get_viewport().size_changed.connect(_ajustar)
	_ajustar()
	_atualizar_continuar()
	# um convite (…/godot/?sala=ABCD) abre logo a entrada na sala
	if OS.has_feature("web") and not Sessao.convite_visto:
		Sessao.convite_visto = true
		var v := str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('sala') || ''", true)).to_upper()
		if v.length() == 4:
			codigo_escrito = v; _abrir_amigos.call_deferred()

func _ajustar() -> void:
	Estilo.ajustar(palco, get_viewport_rect().size, REF)

func _atualizar_continuar() -> void:
	var tem := Guardar.existe()
	botoes.continuar.disabled = not tem
	botoes.continuar.modulate = Color.WHITE if tem else Color(0.55, 0.55, 0.55)

# ---------- ações ----------
func _continuar() -> void:
	Estilo.ecra_inteiro()
	var s = Guardar.carregar()
	if s == null:
		_atualizar_continuar(); return
	Sessao.estado = s
	get_tree().change_scene_to_file("res://cenas/partida.tscn")

func _abrir_nova() -> void:
	Estilo.ecra_inteiro()
	var caixa := _abrir_painel("Nova partida")
	caixa.add_child(_texto("Jogas sozinho contra capitães rivais.\nQuantos adversários?"))
	var linha := HBoxContainer.new()
	linha.alignment = BoxContainer.ALIGNMENT_CENTER
	linha.add_theme_constant_override("separation", 28)
	var num := Estilo.etiqueta(str(adversarios), 110, Estilo.OURO)
	num.custom_minimum_size = Vector2(160, 0)
	var menos := _redondo("−")
	var mais := _redondo("+")
	menos.pressed.connect(func():
		adversarios = maxi(1, adversarios - 1); num.text = str(adversarios))
	mais.pressed.connect(func():
		adversarios = mini(5, adversarios + 1); num.text = str(adversarios))
	linha.add_child(menos); linha.add_child(num); linha.add_child(mais)
	caixa.add_child(linha)
	if Guardar.existe(): caixa.add_child(_texto("A partida guardada será substituída.", 36))
	var fim := HBoxContainer.new()
	fim.alignment = BoxContainer.ALIGNMENT_CENTER
	fim.add_theme_constant_override("separation", 24)
	var ir := Estilo.botao("Zarpar", 46, 420)
	ir.pressed.connect(_nova_partida)
	var am := Estilo.botao("Com amigos", 46, 420)
	am.pressed.connect(_abrir_amigos)
	fim.add_child(ir); fim.add_child(am)
	caixa.add_child(fim)

func _nova_partida() -> void:
	var jogadores := [{"id": "eu", "nome": "Tu", "companhia": "escuna"}]
	var nomes := ["Brás", "Mara", "Duarte", "Rita", "Tomé"]
	for i in adversarios: jogadores.append({"id": "b" + str(i), "nome": nomes[i], "bot": true})
	var semente := -1
	if OS.has_feature("web"):
		# ?semente=N no endereço repete sempre a mesma partida (para testes)
		var v = JavaScriptBridge.eval("new URLSearchParams(location.search).get('semente') || ''", true)
		if str(v).is_valid_int(): semente = int(str(v))
	var s := Mo.criar_partida(jogadores, semente)
	Mo.iniciar_ronda(s)
	Guardar.gravar(s)
	Sessao.estado = s
	get_tree().change_scene_to_file("res://cenas/partida.tscn")

func _abrir_opcoes() -> void:
	var caixa := _abrir_painel("Opções")
	caixa.add_child(_texto("Som e música: ainda não existem (fase F6 do roadmap)."))
	var apagar := Estilo.botao("Apagar partida", 40, 520)
	apagar.disabled = not Guardar.existe()
	apagar.pressed.connect(func():
		Guardar.apagar(); _atualizar_continuar(); _fechar_painel())
	caixa.add_child(apagar)
	caixa.add_child(_texto("Sol das Caraíbas · regras V2.1 · Godot %s" % Engine.get_version_info().string.get_slice(" ", 0), 30))

# ---------- jogar com amigos (cada um no seu telemóvel) ----------
func _abrir_amigos() -> void:
	Estilo.ecra_inteiro()
	var g := Rede.guardada()
	if nome_escrito == "": nome_escrito = str(g.get("nome", ""))
	var caixa := _abrir_painel("Jogar com amigos")
	caixa.add_child(_texto("Cada jogador usa o seu telemóvel. Como te chamas?", 36))
	var campo := LineEdit.new()
	campo.text = nome_escrito
	campo.placeholder_text = "Capitão"
	campo.max_length = 18
	campo.alignment = HORIZONTAL_ALIGNMENT_CENTER
	campo.custom_minimum_size = Vector2(0, 110)
	campo.add_theme_font_override("font", Estilo.texto())
	campo.add_theme_font_size_override("font_size", 50)
	campo.add_theme_color_override("font_color", Estilo.TINTA)
	campo.add_theme_color_override("font_placeholder_color", Color(0.35, 0.25, 0.15, 0.55))
	campo.add_theme_color_override("caret_color", Estilo.TINTA)
	for e in ["normal", "focus"]:
		var sbc := StyleBoxFlat.new()
		sbc.bg_color = Color("#fff6da")
		sbc.border_color = Color("#c98a2b") if e == "normal" else Color("#7a3418")
		sbc.set_border_width_all(5); sbc.set_corner_radius_all(20); sbc.set_content_margin_all(14)
		campo.add_theme_stylebox_override(e, sbc)
	campo.text_changed.connect(func(tx): nome_escrito = tx)
	caixa.add_child(campo)
	var linha := HBoxContainer.new()
	linha.alignment = BoxContainer.ALIGNMENT_CENTER
	linha.add_theme_constant_override("separation", 24)
	if codigo_escrito.length() == 4:
		var e := Estilo.botao("Entrar na sala " + codigo_escrito, 44, 620)
		e.pressed.connect(func(): _ligar("entrar"))
		linha.add_child(e)
	else:
		var c := Estilo.botao("Criar sala", 44, 420)
		c.pressed.connect(func(): _ligar("criar"))
		var e := Estilo.botao("Tenho um código", 44, 420)
		e.pressed.connect(_abrir_codigo)
		linha.add_child(c); linha.add_child(e)
	caixa.add_child(linha)
	if str(g.get("codigo", "")) != "" and str(g.get("token", "")) != "" and codigo_escrito == "":
		var v := Estilo.botao("Voltar à sala " + str(g.codigo), 40, 620)
		v.pressed.connect(func(): _ligar("retomar"))
		caixa.add_child(v)

func _abrir_codigo() -> void:
	var caixa := _abrir_painel("Código da sala")
	var mostra := Estilo.etiqueta(" ".join((codigo_escrito + "____").substr(0, 4).split("")), 110, Estilo.OURO)
	mostra.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	caixa.add_child(mostra)
	var teclas := GridContainer.new()
	teclas.columns = 9
	teclas.add_theme_constant_override("h_separation", 8)
	teclas.add_theme_constant_override("v_separation", 8)
	for l in Array("ABCDEFGHJKLMNPQRSTUVWXYZ<".split("")):
		var b := Estilo.botao(l, 44, 0)
		b.custom_minimum_size = Vector2(100, 100)
		b.pressed.connect(func():
			if l == "<": codigo_escrito = codigo_escrito.left(-1)
			elif codigo_escrito.length() < 4: codigo_escrito += l
			if codigo_escrito.length() == 4: _abrir_amigos()
			else: _abrir_codigo())
		teclas.add_child(b)
	var centro := CenterContainer.new()
	centro.add_child(teclas)
	caixa.add_child(centro)

func _ligar(modo: String) -> void:
	var n := nome_escrito.strip_edges()
	if n == "": n = "Capitão"
	rede = Rede.obter(get_tree())
	if not rede.mensagem.is_connected(_da_rede): rede.mensagem.connect(_da_rede)
	match modo:
		"criar": rede.criar(n)
		"entrar": rede.entrar(codigo_escrito, n)
		_: rede.retomar()
	var caixa := _abrir_painel("A ligar…", _sair_sala)
	caixa.add_child(_texto("À procura da sala. Se demorar, confirma a ligação à internet.", 36))

func _sair_sala() -> void:
	if rede:
		if rede.mensagem.is_connected(_da_rede): rede.mensagem.disconnect(_da_rede)
		rede.sair(false)
	codigo_escrito = ""
	_fechar_painel()

func _da_rede(m: Dictionary) -> void:
	match str(m.get("t", "")):
		"erro":
			var caixa := _abrir_painel("Não deu", _sair_sala)
			caixa.add_child(_texto(str(m.get("msg", "")), 40))
			var b := Estilo.botao("Voltar", 44, 420)
			b.pressed.connect(func(): _sair_sala(); _abrir_amigos())
			caixa.add_child(b)
		"estado":
			if m.get("estado") is Dictionary:
				rede.mensagem.disconnect(_da_rede)
				Sessao.estado = m.estado
				get_tree().change_scene_to_file("res://cenas/partida.tscn")
			elif bool(m.sala.get("emJogo", false)):
				var caixa := _abrir_painel("Partida a decorrer", _sair_sala)
				caixa.add_child(_texto("Esta sala já começou a partida sem ti. Pede ao anfitrião uma sala nova.", 38))
			else: _abrir_sala()

func _abrir_sala() -> void:
	var sala: Dictionary = rede.sala
	var caixa := _abrir_painel("Sala " + str(sala.codigo), _sair_sala)
	caixa.add_theme_constant_override("separation", 14)
	var lobby: Array = sala.lobby
	var nomes := []
	for j in lobby:
		nomes.append(str(j.nome) + (" (tu)" if j.id == rede.jogador_id else "") + (" · rival do jogo" if j.bot else ("" if j.ligado else " · sem ligação")))
	caixa.add_child(_texto("Os amigos entram com este código no menu, em Nova partida, Com amigos.", 30))
	caixa.add_child(_texto("\n".join(nomes), 36))
	var linha := HBoxContainer.new()
	linha.alignment = BoxContainer.ALIGNMENT_CENTER
	linha.add_theme_constant_override("separation", 18)
	var conv := Estilo.botao("Convidar", 38, 300)
	conv.pressed.connect(_convidar)
	linha.add_child(conv)
	if rede.sou_anfitriao():
		var bot := Estilo.botao("Juntar rival", 38, 300)
		bot.disabled = lobby.size() >= 12
		bot.pressed.connect(func(): rede.enviar({"t": "adicionarBot"}))
		linha.add_child(bot)
		var rel := Estilo.botao("Relógio: " + ("sim" if relogio else "não"), 38, 300)
		rel.pressed.connect(func(): relogio = not relogio; _abrir_sala())
		linha.add_child(rel)
		caixa.add_child(linha)
		var ir := Estilo.botao("Começar" if lobby.size() >= 2 else "Faltam jogadores", 46, 520)
		ir.disabled = lobby.size() < 2
		ir.pressed.connect(func(): rede.enviar({"t": "iniciar", "perfil": "normal" if relogio else "livre"}))
		caixa.add_child(ir)
	else:
		caixa.add_child(linha)
		caixa.add_child(_texto("À espera que o anfitrião comece a partida.", 34))

func _convidar() -> void:
	if not OS.has_feature("web"):
		DisplayServer.clipboard_set(str(rede.codigo)); return
	# abre a partilha do telemóvel; onde não existe, copia a ligação
	JavaScriptBridge.eval("(function(){var u=location.origin+location.pathname+'?sala=%s';var d={title:'Sol das Caraíbas',text:'Entra na minha sala %s',url:u};if(navigator.share){navigator.share(d).catch(function(){});}else if(navigator.clipboard){navigator.clipboard.writeText(u);}})()" % [rede.codigo, rede.codigo], true)

# ---------- painel sobre o menu ----------
func _abrir_painel(titulo: String, ao_fechar := Callable()) -> VBoxContainer:
	_fechar_painel()
	var fechar := ao_fechar if ao_fechar.is_valid() else _fechar_painel
	painel = Control.new()
	painel.size = REF
	palco.add_child(painel)
	var veu := ColorRect.new()
	veu.color = Color(0.03, 0.08, 0.16, 0.72)
	veu.position = Vector2(-2000, -1000); veu.size = Vector2(5672, 2941)
	veu.gui_input.connect(func(ev):
		if ev is InputEventMouseButton and ev.pressed and not ao_fechar.is_valid(): _fechar_painel())
	painel.add_child(veu)
	var centro := CenterContainer.new()
	centro.size = REF
	centro.mouse_filter = MOUSE_FILTER_IGNORE
	painel.add_child(centro)
	var moldura := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#f6dfa6")
	sb.border_color = Color("#c98a2b")
	sb.set_border_width_all(6)
	sb.set_corner_radius_all(26)
	sb.set_content_margin_all(34)
	sb.shadow_color = Color(0, 0, 0, 0.5); sb.shadow_size = 18
	moldura.add_theme_stylebox_override("panel", sb)
	moldura.custom_minimum_size = Vector2(1000, 0)
	centro.add_child(moldura)
	var caixa := VBoxContainer.new()
	caixa.add_theme_constant_override("separation", 22)
	moldura.add_child(caixa)
	var topo := HBoxContainer.new()
	var t := Estilo.etiqueta(titulo, 66)
	t.size_flags_horizontal = SIZE_EXPAND_FILL
	var x := _redondo("×")
	x.pressed.connect(fechar)
	topo.add_child(t); topo.add_child(x)
	caixa.add_child(topo)
	return caixa

func _fechar_painel() -> void:
	if painel and is_instance_valid(painel): painel.queue_free()
	painel = null

func _texto(txt: String, tamanho := 42) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_override("font", Estilo.texto())
	l.add_theme_font_size_override("font_size", tamanho)
	l.add_theme_color_override("font_color", Estilo.TINTA)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l

func _redondo(txt: String) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(120, 120)
	b.size_flags_vertical = SIZE_SHRINK_CENTER
	b.add_theme_font_override("font", Estilo.titulo())
	b.add_theme_font_size_override("font_size", 70)
	b.add_theme_color_override("font_color", Estilo.CREME)
	for estado in ["normal", "hover", "pressed", "focus"]:
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color("#7a3418") if estado != "pressed" else Color("#5a2410")
		sb.border_color = Color("#e0a63a"); sb.set_border_width_all(5); sb.set_corner_radius_all(60)
		b.add_theme_stylebox_override(estado, sb)
	return b
