# Ligação ao servidor de salas (WebSocket). Vive na raiz da árvore para sobreviver às mudanças de cena
# e volta a ligar-se sozinha quando o telemóvel perde a rede.
class_name Rede
extends Node

signal mensagem(m: Dictionary)   # qualquer mensagem do servidor
signal ligacao(ativa: bool)

const FICHEIRO := "user://sala.json"
const SERVIDOR := "wss://sol-production-30013afd.up.railway.app/ws"

var ws: WebSocketPeer
var ligada := false
var codigo := ""
var token := ""
var admin_token := ""
var jogador_id := ""
var nome := ""
var sala := {}            # última informação da sala
var recebida_em := 0      # relógio local quando chegou
var espera := 0.0
var fila := []
var fechar := false

static func endereco() -> String:
	if OS.has_environment("SOL_SERVIDOR"): return OS.get_environment("SOL_SERVIDOR")
	if OS.has_feature("web"):
		return str(JavaScriptBridge.eval("(location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'", true))
	return SERVIDOR

# A raiz da árvore guarda a ligação; devolve a que já existe ou cria uma nova.
static func obter(arvore: SceneTree) -> Rede:
	if Sessao.rede and is_instance_valid(Sessao.rede): return Sessao.rede
	var r := Rede.new()
	r.name = "Rede"
	arvore.root.add_child.call_deferred(r)
	Sessao.rede = r
	r._carregar()
	return r

static func guardada() -> Dictionary:
	if not FileAccess.file_exists(FICHEIRO): return {}
	var v = JSON.parse_string(FileAccess.get_file_as_string(FICHEIRO))
	return v if v is Dictionary else {}

func _carregar() -> void:
	var v := Rede.guardada()
	nome = str(v.get("nome", ""))
	codigo = str(v.get("codigo", ""))
	token = str(v.get("token", ""))
	admin_token = str(v.get("adminToken", ""))
	jogador_id = str(v.get("jogadorId", ""))

func _gravar() -> void:
	var f := FileAccess.open(FICHEIRO, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify({"nome": nome, "codigo": codigo, "token": token, "adminToken": admin_token, "jogadorId": jogador_id}))

func _abrir() -> void:
	if ws: ws.close()
	if ligada:
		ligada = false; ligacao.emit(false)
	espera = 0.0
	ws = WebSocketPeer.new()
	ws.inbound_buffer_size = 1 << 20
	ws.connect_to_url(Rede.endereco())

func criar(n: String) -> void:
	nome = n; codigo = ""; token = ""; admin_token = ""; jogador_id = ""; _gravar()
	fechar = false
	fila = [{"t": "criar", "nome": n, "cliente": "godot"}]
	_abrir()

func entrar(cod: String, n: String) -> void:
	# o mesmo telemóvel a voltar à mesma sala recupera o lugar
	if cod != codigo: token = ""; admin_token = ""; jogador_id = ""
	nome = n; codigo = cod; _gravar()
	fechar = false
	fila = [_pedido_entrada()]
	_abrir()

func retomar() -> void:
	fechar = false
	fila = [_pedido_entrada()]
	_abrir()

func _pedido_entrada() -> Dictionary:
	var m := {"t": "entrar", "codigo": codigo, "cliente": "godot"}
	m.nome = nome
	if token != "": m.token = token
	if admin_token != "": m.adminToken = admin_token
	return m

func enviar(m: Dictionary) -> void:
	if ligada and ws and ws.get_ready_state() == WebSocketPeer.STATE_OPEN: ws.send_text(JSON.stringify(m))

func sair(esquecer := true) -> void:
	fechar = true
	if ws: ws.close()
	ligada = false
	if esquecer:
		codigo = ""; token = ""; admin_token = ""; jogador_id = ""; _gravar()

func sou_anfitriao() -> bool:
	return bool(sala.get("admin", false))

# Segundos que faltam para o fim da fase (0 se não há relógio).
func segundos() -> int:
	if sala.get("prazo") == null: return 0
	var passou := Time.get_ticks_msec() - recebida_em
	return maxi(0, int((float(sala.prazo) - float(sala.agora) - passou) / 1000.0))

func _process(delta: float) -> void:
	if ws == null: return
	ws.poll()
	match ws.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not ligada:
				ligada = true
				for m in fila: ws.send_text(JSON.stringify(m))
				fila = []
				ligacao.emit(true)
			while ws.get_available_packet_count() > 0:
				var v = JSON.parse_string(ws.get_packet().get_string_from_utf8())
				if v is Dictionary: _receber(v)
		WebSocketPeer.STATE_CLOSED:
			if ligada:
				ligada = false
				ligacao.emit(false)
			if fechar:
				ws = null; return
			# tenta outra vez de 2 em 2 segundos; com lugar na sala, pede-o de volta
			espera += delta
			if espera >= 2.0:
				espera = 0.0
				if fila.is_empty() and codigo != "": fila = [_pedido_entrada()]
				_abrir()

func _receber(m: Dictionary) -> void:
	match str(m.get("t", "")):
		"credenciais":
			codigo = str(m.get("codigo", codigo))
			if m.get("token") != null: token = str(m.token)
			if m.get("jogadorId") != null: jogador_id = str(m.jogadorId)
			if m.get("adminToken") != null: admin_token = str(m.adminToken)
			_gravar()
		"estado":
			sala = m.get("sala", {})
			recebida_em = Time.get_ticks_msec()
			if m.get("estado") is Dictionary: m.estado = Guardar.inteiros(m.estado)
	mensagem.emit(m)
