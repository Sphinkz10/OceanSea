# Ecrã provisório da partida: mostra que a partida foi criada e guardada.
# O mapa jogável (ecrã 02-Mapa) substitui este ecrã na próxima entrega.
extends Control

const Mo = preload("res://regras/motor.gd")

func _ready() -> void:
	var fundo := TextureRect.new()
	fundo.texture = load("res://arte/ecras/02-mapa.webp")
	fundo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	fundo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	fundo.set_anchors_preset(PRESET_FULL_RECT)
	fundo.modulate = Color(0.25, 0.3, 0.4)
	add_child(fundo)
	var centro := CenterContainer.new()
	centro.set_anchors_preset(PRESET_FULL_RECT)
	add_child(centro)
	var caixa := VBoxContainer.new()
	caixa.add_theme_constant_override("separation", 18)
	centro.add_child(caixa)
	var s: Dictionary = Sessao.estado
	var eu = Mo.jog(s, "eu")
	var nav: Dictionary = Mo.navios_de(s, "eu")[0]
	caixa.add_child(Estilo.etiqueta("Ronda %d de %d" % [s.ronda, s.rondasTotal], 60, Estilo.OURO))
	caixa.add_child(Estilo.etiqueta(s.acontecimento.nome, 40))
	caixa.add_child(Estilo.etiqueta("O teu navio está em %s · %d moedas · %d adversários" % [Mo.nome_p(nav.porto), eu.dinheiro, s.jogadores.size() - 1], 30))
	caixa.add_child(Estilo.etiqueta("Missão secreta: %s" % Mo.D.MISSOES[eu.missao].nome, 30))
	caixa.add_child(Estilo.etiqueta("Partida guardada. O mapa jogável é a próxima entrega.", 26))
	var voltar := Estilo.botao("Menu")
	voltar.pressed.connect(func(): get_tree().change_scene_to_file("res://cenas/menu.tscn"))
	caixa.add_child(voltar)
