# Estado partilhado entre cenas.
class_name Sessao
extends RefCounted

static var estado: Dictionary = {}
static var rede: Node = null      # ligação à sala, quando se joga com amigos
static var convite_visto := false
