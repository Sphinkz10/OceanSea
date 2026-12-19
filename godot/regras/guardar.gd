# Guardar e carregar a partida a solo (user://, no browser fica no IndexedDB).
class_name Guardar
extends RefCounted

const CAMINHO := "user://partida_solo.json"

static func existe() -> bool:
	return FileAccess.file_exists(CAMINHO)

static func gravar(s: Dictionary) -> void:
	var f := FileAccess.open(CAMINHO, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(s))

static func carregar() -> Variant:
	if not existe(): return null
	var v = JSON.parse_string(FileAccess.get_file_as_string(CAMINHO))
	return _inteiros(v) if v is Dictionary else null

static func apagar() -> void:
	if existe(): DirAccess.remove_absolute(CAMINHO)

# O JSON devolve todos os números como float; o motor conta com inteiros.
static func _inteiros(v):
	if v is float and v == floor(v) and absf(v) < 9.0e15: return int(v)
	if v is Array:
		for i in v.size(): v[i] = _inteiros(v[i])
	elif v is Dictionary:
		for k in v.keys(): v[k] = _inteiros(v[k])
	return v
