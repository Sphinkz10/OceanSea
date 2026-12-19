# Estilo comum: letras e cores tiradas dos ecrãs de referência.
class_name Estilo
extends RefCounted

const CREME := Color("#f8e9c4")
const CONTORNO := Color("#3a1d0c")
const OURO := Color("#f2c14e")
const TINTA := Color("#2b1708")

static var _titulo: Font
static var _texto: Font

static func titulo() -> Font:
	if not _titulo: _titulo = load("res://fontes/Fraunces_700Bold.ttf")
	return _titulo

static func texto() -> Font:
	if not _texto: _texto = load("res://fontes/Nunito_700Bold.ttf")
	return _texto

# Etiqueta creme com contorno escuro, como as letras das placas de madeira.
static func etiqueta(txt: String, tamanho := 44, cor := CREME) -> Label:
	var l := Label.new()
	l.text = txt
	l.add_theme_font_override("font", titulo())
	l.add_theme_font_size_override("font_size", tamanho)
	l.add_theme_color_override("font_color", cor)
	l.add_theme_color_override("font_outline_color", CONTORNO)
	l.add_theme_constant_override("outline_size", maxi(4, tamanho / 6))
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.45))
	l.add_theme_constant_override("shadow_offset_y", 3)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	return l

# Botão em placa de madeira. Responde ao toque com brilho e um pequeno afundar.
static func placa(textura: Texture2D, txt := "", tamanho := 44) -> TextureButton:
	var b := TextureButton.new()
	b.texture_normal = textura
	b.ignore_texture_size = true
	b.stretch_mode = TextureButton.STRETCH_SCALE
	b.custom_minimum_size = textura.get_size()
	b.size = textura.get_size()
	if txt != "":
		var l := etiqueta(txt, tamanho)
		l.set_anchors_preset(Control.PRESET_FULL_RECT)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(l)
	b.mouse_entered.connect(func(): if not b.disabled: b.modulate = Color(1.12, 1.08, 1.0))
	b.mouse_exited.connect(func(): b.modulate = Color.WHITE if not b.disabled else Color(0.6, 0.6, 0.6))
	b.button_down.connect(func():
		b.pivot_offset = b.size / 2
		b.create_tween().tween_property(b, "scale", Vector2(0.96, 0.96), 0.06))
	b.button_up.connect(func(): b.create_tween().tween_property(b, "scale", Vector2.ONE, 0.1))
	return b

# Botão de madeira com aro dourado, desenhado por código (para textos que não existem nas placas ilustradas).
static func botao(txt: String, tamanho := 40, largura := 420) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(largura, 112)
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	b.add_theme_font_override("font", titulo())
	b.add_theme_font_size_override("font_size", int(tamanho * 1.2))
	b.focus_mode = Control.FOCUS_NONE
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]: b.add_theme_color_override(c, CREME)
	b.add_theme_color_override("font_disabled_color", Color(0.75, 0.7, 0.62))
	b.add_theme_color_override("font_outline_color", CONTORNO)
	b.add_theme_constant_override("outline_size", 7)
	var cores := {"normal": Color("#7a3418"), "hover": Color("#8c3f1f"), "pressed": Color("#5a2410"), "focus": Color("#7a3418"), "disabled": Color("#6b5a50")}
	for estado in cores:
		var sb := StyleBoxFlat.new()
		sb.bg_color = cores[estado]
		sb.border_color = Color("#e8b04a") if estado != "disabled" else Color("#9a8a70")
		sb.set_border_width_all(6)
		sb.set_corner_radius_all(30)
		sb.shadow_color = Color(0, 0, 0, 0.35); sb.shadow_size = 6; sb.shadow_offset = Vector2(0, 4)
		b.add_theme_stylebox_override(estado, sb)
	return b

# As letras do jogo não têm setas nem vistos: troca-os por palavras antes de mostrar.
static func limpo(txt: String) -> String:
	return txt.replace(" → ", " para ").replace(" ↔ ", " – ").replace("→", "para").replace("↔", "–")

# Ajusta o palco (desenho 16:9) ao ecrã. Com o telemóvel ao alto, roda o jogo 90 graus
# para se jogar sempre deitado, mesmo com a rotação automática desligada.
static func ajustar(palco: Control, ecra: Vector2, ref: Vector2) -> void:
	if ecra.y > ecra.x * 1.05:
		var e := minf(ecra.y / ref.x, ecra.x / ref.y)
		palco.rotation = PI / 2
		palco.scale = Vector2(e, e)
		palco.position = Vector2((ecra.x + ref.y * e) / 2, (ecra.y - ref.x * e) / 2)
	else:
		var e := minf(ecra.x / ref.x, ecra.y / ref.y)
		palco.rotation = 0
		palco.scale = Vector2(e, e)
		palco.position = (ecra - ref * e) / 2

# No telemóvel, pede ecrã inteiro e tenta prender a orientação deitada (só funciona dentro de um toque).
static func ecra_inteiro() -> void:
	if not OS.has_feature("web") or not DisplayServer.is_touchscreen_available(): return
	JavaScriptBridge.eval("(function(){var d=document.documentElement;if(!document.fullscreenElement&&d.requestFullscreen){d.requestFullscreen().then(function(){if(screen.orientation&&screen.orientation.lock){screen.orientation.lock('landscape').catch(function(){});}}).catch(function(){});}})()", true)
