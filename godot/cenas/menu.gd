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
	var ir := Estilo.botao("Zarpar", 46, 520)
	ir.pressed.connect(_nova_partida)
	caixa.add_child(ir)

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

# ---------- painel sobre o menu ----------
func _abrir_painel(titulo: String) -> VBoxContainer:
	_fechar_painel()
	painel = Control.new()
	painel.size = REF
	palco.add_child(painel)
	var veu := ColorRect.new()
	veu.color = Color(0.03, 0.08, 0.16, 0.72)
	veu.position = Vector2(-2000, -1000); veu.size = Vector2(5672, 2941)
	veu.gui_input.connect(func(ev):
		if ev is InputEventMouseButton and ev.pressed: _fechar_painel())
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
	x.pressed.connect(_fechar_painel)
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
