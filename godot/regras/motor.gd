# Sol das Caraíbas — motor de regras V2.1 em GDScript.
# Tradução fiel de shared/motor.js: com a mesma semente dá exatamente a mesma partida.
# O estado é um Dictionary simples (serializável em JSON). Sem exceções em GDScript:
# as funções que podem falhar devolvem um texto de erro ("" quando correu bem).
class_name Motor
extends RefCounted

const D = preload("res://regras/dados.gd")
const M32 := 0xFFFFFFFF

static var _vizinhos: Dictionary = {}

# ---------- utilitários ----------
static func vizinhos() -> Dictionary:
	if _vizinhos.is_empty():
		for p in D.PORTOS: _vizinhos[p] = []
		for r in D.ROTAS:
			_vizinhos[r[0]].append(r[1]); _vizinhos[r[1]].append(r[0])
	return _vizinhos

static func rota_id(a: String, b: String) -> String:
	return a + "-" + b if a < b else b + "-" + a

static func distancias(origem: String) -> Dictionary:
	var d := {origem: 0}
	var fila := [origem]
	var v := vizinhos()
	while fila.size():
		var p = fila.pop_front()
		for q in v[p]:
			if not d.has(q):
				d[q] = d[p] + 1; fila.append(q)
	return d

static func _imul(a: int, b: int) -> int:
	a &= M32; b &= M32
	return (a * (b & 0xFFFF) + (((a * (b >> 16)) & 0xFFFF) << 16)) & M32

static func rnd(s: Dictionary) -> float: # mulberry32, igual ao JS
	s.rng = (int(s.rng) + 0x6D2B79F5) & M32
	var t: int = s.rng
	t = _imul(t ^ (t >> 15), t | 1)
	t = (t ^ ((t + _imul(t ^ (t >> 7), t | 61)) & M32)) & M32
	return float((t ^ (t >> 14)) & M32) / 4294967296.0

static func baralhar(s: Dictionary, arr: Array) -> Array:
	var a := arr.duplicate()
	for i in range(a.size() - 1, 0, -1):
		var j := int(floor(rnd(s) * (i + 1)))
		var t = a[i]; a[i] = a[j]; a[j] = t
	return a

static func escolher(s: Dictionary, arr: Array):
	return arr[int(floor(rnd(s) * arr.size()))]

static func soma_carga(c: Dictionary) -> int:
	var t := 0
	for k in c: t += int(c[k])
	return t

# Ordenação estável (como Array.prototype.sort do JS). cmp(a, b) < 0 põe a primeiro.
static func ordenar(arr: Array, cmp: Callable) -> Array:
	if arr.size() <= 1: return arr.duplicate()
	var meio := arr.size() / 2
	var e := ordenar(arr.slice(0, meio), cmp)
	var d := ordenar(arr.slice(meio), cmp)
	var r := []
	var i := 0
	var k := 0
	while i < e.size() and k < d.size():
		if cmp.call(e[i], d[k]) <= 0:
			r.append(e[i]); i += 1
		else:
			r.append(d[k]); k += 1
	while i < e.size():
		r.append(e[i]); i += 1
	while k < d.size():
		r.append(d[k]); k += 1
	return r

static func jog(s: Dictionary, id) -> Variant:
	for j in s.jogadores:
		if j.id == id: return j
	return null

static func navio(s: Dictionary, id) -> Variant:
	for n in s.navios:
		if n.id == id: return n
	return null

static func navios_de(s: Dictionary, id) -> Array:
	return s.navios.filter(func(n): return n.dono == id)

static func nome_j(s: Dictionary, id) -> String:
	var j = jog(s, id)
	return j.nome if j else "?"

static func nome_p(p) -> String:
	return D.PORTOS[p].nome if p != null and D.PORTOS.has(p) else str(p)

static func nome_m(m) -> String:
	return D.MERCADORIAS[m].nome if D.MERCADORIAS.has(m) else str(m)

static func contrato_def(id) -> Variant:
	for c in D.CONTRATOS:
		if c.id == id: return c
	return null

static func registar(s: Dictionary, texto: String, privado_para = null, tipo := "info") -> void:
	var e := {"ronda": s.ronda, "fase": s.fase, "texto": texto, "tipo": tipo}
	if privado_para != null:
		var j = jog(s, privado_para)
		if j: j.registo.append(e)
	else:
		s.registo.append(e)

static func _tem_pacto(s: Dictionary, a, b) -> bool:
	for p in s.pactos:
		if (p[0] == a and p[1] == b) or (p[1] == a and p[0] == b): return true
	return false

# ---------- criação ----------
# jogadores: [{id, nome, bot?, companhia?}]
static func criar_partida(jogadores: Array, seed: int = -1, modo = null, rondas = null) -> Dictionary:
	var n := jogadores.size()
	assert(n >= 2 and n <= 12, "A partida precisa de 2 a 12 jogadores.")
	if seed < 0: seed = int(Time.get_unix_time_from_system() * 1000.0) % 2147483647
	var m: String = modo if modo else D.modo_para(n)
	var s := {
		"versao": "V2.1", "modo": m, "rondasTotal": rondas if rondas else D.MODOS[m].rondas, "ronda": 0, "fase": "lobby",
		"rng": seed & M32, "seed": seed, "jogadores": [], "navios": [], "mercado": {}, "descobertas": {},
		"contratosVisiveis": [], "baralhoContratos": [], "contratosFeitos": [],
		"baralhoCartas": [], "descarte": [], "baralhoAcontecimentos": [], "acontecimento": null,
		"prioridade": 0, "ordens": {}, "combates": [], "acordos": [], "pactos": [], "registo": [],
		"movimentos": [], "resumo": null, "resultado": null, "seqId": 1,
	}
	for p in D.PORTOS: s.mercado[p] = {"stock": D.MERCADO.stockInicial, "vendido": {}}
	for d in D.DESCOBERTAS: s.descobertas[d] = {"exploradaPor": null}
	var cartas := []
	for c in D.CARTAS: cartas.append_array([c, c, c])
	s.baralhoCartas = baralhar(s, cartas)
	s.baralhoContratos = baralhar(s, D.CONTRATOS.map(func(c): return c.id))
	s.contratosVisiveis = s.baralhoContratos.slice(0, 3)
	s.baralhoContratos = s.baralhoContratos.slice(3)
	s.baralhoAcontecimentos = baralhar(s, D.ACONTECIMENTOS.map(func(a): return a.id))
	var missoes := baralhar(s, D.MISSOES.keys())
	var portos_iniciais := baralhar(s, ["SB", "BF", "IC", "IP", "SC", "IE", "PR", "TO", "IN"])
	var livres := []
	for c in D.COMPANHIAS:
		if not jogadores.any(func(dj): return dj.get("companhia") == c.id): livres.append(c.id)
	for i in n:
		var dj: Dictionary = jogadores[i]
		var companhia = dj.get("companhia")
		if not companhia: companhia = livres.pop_front()
		var infl := {}
		for p in D.PORTOS: infl[p] = 0
		var j := {
			"id": dj.id, "nome": dj.nome, "companhia": companhia, "bot": bool(dj.get("bot", false)),
			"dinheiro": D.INICIO.dinheiro, "divida": 0, "prestigio": 0,
			"influencia": infl, "entrepostos": [], "armazens": {}, "licencas": [], "cartas": [], "missao": missoes[i % missoes.size()],
			"pistas": 0, "artefactos": [], "descobertas": [], "segredosVistos": [],
			"stats": {"contratosPortos": [], "contratos": 0, "clandestinas": 0, "acordos": 0, "vitorias": [], "rotasCarga": [], "primeiraVitoria": false, "entrepostoContrato": []},
			"efeitos": {}, "cartaUsada": false, "acordosRonda": 0, "pronto": false, "registo": [], "intel": [], "descontoUsado": {},
		}
		for k in D.INICIO.cartas: comprar_carta(s, j)
		if D.EQUILIBRIO.sombrasComCarta and j.missao == "sombras" and not ("contrabandista" in j.cartas): j.cartas.append("contrabandista")
		s.jogadores.append(j)
		criar_navio(s, j.id, portos_iniciais[i % portos_iniciais.size()])
	s.prioridade = int(floor(rnd(s) * n))
	return s

static func criar_navio(s: Dictionary, dono, porto: String) -> Dictionary:
	var j = jog(s, dono)
	var num := navios_de(s, dono).size() + 1
	var n := {
		"id": "n" + str(s.seqId), "dono": dono, "tipo": j.companhia, "nome": "Escuna" if num == 1 else "Escuna II", "porto": porto,
		"casco": D.INICIO.casco, "cascoMax": D.INICIO.casco, "artilharia": D.INICIO.artilharia, "manobra": D.INICIO.manobra,
		"tripulacao": D.INICIO.tripulacao, "capacidade": D.INICIO.carga, "carga": {}, "incapacitado": 0, "origem": porto, "rota": null,
	}
	s.seqId += 1
	s.navios.append(n)
	return n

static func comprar_carta(s: Dictionary, j: Dictionary) -> Variant:
	if s.baralhoCartas.is_empty():
		s.baralhoCartas = baralhar(s, s.descarte); s.descarte = []
	if s.baralhoCartas.is_empty(): return null
	var c = s.baralhoCartas.pop_front()
	j.cartas.append(c)
	return c

# ---------- fase 1: acontecimento e mercado ----------
static func iniciar_ronda(s: Dictionary) -> Dictionary:
	s.ronda += 1; s.fase = "acontecimento"
	s.ordens = {}; s.combates = []; s.pactos = []; s.movimentos = []; s.resumo = null
	for j in s.jogadores:
		j.efeitos = {}; j.cartaUsada = false; j.acordosRonda = 0; j.pronto = false; j.intel = []; j.descontoUsado = {}
	for a in s.acordos:
		if a.estado == "pendente": a.estado = "expirado"
	if s.baralhoAcontecimentos.is_empty():
		s.baralhoAcontecimentos = baralhar(s, D.ACONTECIMENTOS.map(func(a): return a.id))
	var proximo = s.baralhoAcontecimentos.pop_front()
	var base: Dictionary
	for a in D.ACONTECIMENTOS:
		if a.id == proximo: base = a
	var ac := {"id": base.id, "tipo": base.tipo, "arte": base.arte}
	var porto = escolher(s, D.PORTOS.keys())
	var rota = escolher(s, D.ROTAS)
	var procuradas := D.MERCADORIAS.keys().filter(func(m):
		for p in D.PORTOS:
			if m in D.PORTOS[p].procura: return true
		return false)
	var merc = escolher(s, procuradas)
	if base.tipo in ["furacao", "festa", "patrulha", "feira"]: ac.porto = porto
	if base.tipo == "tempestade": ac.rota = rota_id(rota[0], rota[1])
	if base.tipo == "escassez": ac.merc = merc
	ac.nome = _preencher(base.nome, ac); ac.desc = _preencher(base.desc, ac)
	s.acontecimento = ac
	var extra := 2 if ac.tipo == "colheita" else 0
	for p in D.PORTOS:
		var m = s.mercado[p]
		if s.ronda > 1 or extra:
			m.stock = mini(D.MERCADO.stockMax + extra, m.stock + (D.MERCADO.producao if s.ronda > 1 else 0) + extra)
		m.vendido = {}
	for n in s.navios:
		if n.incapacitado > 0 and s.ronda - n.incapacitado >= 2:
			n.incapacitado = 0; n.casco = maxi(1, n.casco)
	registar(s, "Ronda %d: %s. %s" % [s.ronda, ac.nome, ac.desc], null, "acontecimento")
	return s

static func _preencher(t: String, ac: Dictionary) -> String:
	var rota_txt := ""
	if ac.get("rota"):
		var partes: PackedStringArray = ac.rota.split("-")
		rota_txt = nome_p(partes[0]) + " ↔ " + nome_p(partes[1])
	return t.replace("{porto}", nome_p(ac.get("porto"))).replace("{rota}", rota_txt).replace("{merc}", nome_m(ac.merc) if ac.get("merc") else "")

static func abrir_negociacao(s: Dictionary) -> void:
	s.fase = "negociacao"
	for j in s.jogadores: j.pronto = false

static func abrir_planeamento(s: Dictionary) -> void:
	s.fase = "planeamento"
	for j in s.jogadores: j.pronto = false

# ---------- preços ----------
static func preco_venda(s: Dictionary, porto, merc) -> int:
	var p: int = D.MERCADORIAS[merc].procura
	var ac = s.acontecimento if s.acontecimento else {}
	if ac.get("tipo") == "festa" and ac.get("porto") == porto: p += 1
	if ac.get("tipo") == "escassez" and ac.get("merc") == merc: p += 2
	return p

static func limite_procura(s: Dictionary, porto) -> int:
	var ac = s.acontecimento if s.acontecimento else {}
	return 6 if ac.get("tipo") == "feira" and ac.get("porto") == porto else D.MERCADO.procuraPorRonda

static func procura_restante(s: Dictionary, porto, merc) -> int:
	if not (merc in D.PORTOS[porto].procura): return 0
	return limite_procura(s, porto) - int(s.mercado[porto].vendido.get(merc, 0))

# ---------- negociação: acordos registados ----------
static func _limpar_lado(x) -> Dictionary:
	if not (x is Dictionary): x = {}
	var carga := {}
	var c = x.get("carga", {})
	if c is Dictionary:
		for m in c:
			if D.MERCADORIAS.has(m) and float(c[m]) > 0: carga[m] = int(floor(float(c[m])))
	var lic = x.get("licenca")
	return {"moedas": maxi(0, int(floor(float(x.get("moedas", 0) if x.get("moedas") else 0)))), "carga": carga, "licenca": lic if lic and D.PORTOS.has(lic) else null}

# Devolve {"erro": texto} ou {"acordo": a}.
static func propor_acordo(s: Dictionary, de, oferta: Dictionary) -> Dictionary:
	if not (s.fase in ["negociacao", "planeamento"]): return {"erro": "Os acordos registados só se fazem na negociação ou no planeamento."}
	var para = jog(s, oferta.get("para"))
	if not para or para.id == de: return {"erro": "Escolhe outro jogador."}
	var texto = oferta.get("texto", "")
	var a := {"id": "a" + str(s.seqId), "ronda": s.ronda, "de": de, "para": para.id, "dar": _limpar_lado(oferta.get("dar")), "receber": _limpar_lado(oferta.get("receber")), "pacto": bool(oferta.get("pacto", false)), "estado": "pendente", "texto": str(texto).substr(0, 140) if texto else ""}
	s.seqId += 1
	a.receber.licenca = null
	if not a.pacto and not a.dar.moedas and not a.receber.moedas and not soma_carga(a.dar.carga) and not soma_carga(a.receber.carga) and not a.dar.licenca:
		return {"erro": "O acordo está vazio."}
	var e := _verificar_recursos_acordo(s, de, a.dar)
	if e: return {"erro": e}
	s.acordos.append(a)
	return {"acordo": a}

static func limite_acordos(j: Dictionary) -> int:
	return 1 + int(j.efeitos.get("mensageiro", 0))

static func _verificar_recursos_acordo(s: Dictionary, quem, lado: Dictionary) -> String:
	var j = jog(s, quem)
	if lado.moedas > j.dinheiro: return "%s não tem %d moedas." % [j.nome, lado.moedas]
	for m in lado.carga:
		var tem := 0
		for n in navios_de(s, quem): tem += int(n.carga.get(m, 0))
		if tem < lado.carga[m]: return "%s não tem %d %s a bordo." % [j.nome, lado.carga[m], nome_m(m)]
	if lado.licenca and j.influencia[lado.licenca] < 2: return "Para conceder uma licença em %s é preciso influência 2." % nome_p(lado.licenca)
	return ""

static func _transferir_carga(navios: Array, de, para, carga: Dictionary) -> bool:
	for m in carga:
		var q: int = carga[m]
		var nd := navios.filter(func(n): return n.dono == de and int(n.carga.get(m, 0)) > 0)
		for a in nd:
			var b = null
			for x in navios:
				if x.dono == para and x.porto == a.porto and soma_carga(x.carga) < x.capacidade:
					b = x; break
			if b == null: continue
			var t := mini(q, mini(a.carga[m], b.capacidade - soma_carga(b.carga)))
			a.carga[m] -= t
			if not a.carga[m]: a.carga.erase(m)
			b.carga[m] = int(b.carga.get(m, 0)) + t; q -= t
			if not q: break
		if q > 0: return false
	return true

static func _pode_transferir(s: Dictionary, de, para, carga: Dictionary) -> bool:
	return _transferir_carga(s.navios.duplicate(true), de, para, carga)

static func responder_acordo(s: Dictionary, quem, id, aceitar: bool) -> String:
	var a = null
	for x in s.acordos:
		if x.id == id: a = x
	if not a or a.estado != "pendente": return "Este acordo já não está disponível."
	if quem != a.para and not (quem == a.de and not aceitar): return "Não és o destinatário deste acordo."
	if not aceitar:
		a.estado = "cancelado" if quem == a.de else "recusado"
		registar(s, "%s recusou o acordo de %s." % [nome_j(s, a.para), nome_j(s, a.de)], a.de)
		return ""
	var jd = jog(s, a.de)
	var jp = jog(s, a.para)
	if jd.acordosRonda >= limite_acordos(jd): return "%s já usou os acordos registados desta ronda." % jd.nome
	if jp.acordosRonda >= limite_acordos(jp): return "Já usaste os acordos registados desta ronda (o Mensageiro dá mais um)."
	var e := _verificar_recursos_acordo(s, a.de, a.dar)
	if e: return e
	e = _verificar_recursos_acordo(s, a.para, a.receber)
	if e: return e
	var msg_carga := "Para trocar carga, os dois precisam de navios no mesmo porto e espaço no porão."
	if soma_carga(a.dar.carga) and not _pode_transferir(s, a.de, a.para, a.dar.carga): return msg_carga
	if soma_carga(a.receber.carga) and not _pode_transferir(s, a.para, a.de, a.receber.carga): return msg_carga
	jd.dinheiro -= a.dar.moedas; jp.dinheiro += a.dar.moedas
	jp.dinheiro -= a.receber.moedas; jd.dinheiro += a.receber.moedas
	_transferir_carga(s.navios, a.de, a.para, a.dar.carga); _transferir_carga(s.navios, a.para, a.de, a.receber.carga)
	if a.dar.licenca and not (a.dar.licenca in jp.licencas): jp.licencas.append(a.dar.licenca)
	if a.pacto: s.pactos.append([a.de, a.para])
	jd.acordosRonda += 1; jp.acordosRonda += 1; jd.stats.acordos += 1; jp.stats.acordos += 1
	a.estado = "aceite"
	registar(s, "Acordo registado entre %s e %s%s." % [jd.nome, jp.nome, " (pacto de não agressão)" if a.pacto else ""], null, "acordo")
	return ""

# ---------- cartas de intriga ----------
# Devolve {"erro": texto} ou {"msg": texto}.
static func jogar_carta(s: Dictionary, quem, carta: String, alvo = null) -> Dictionary:
	var j = jog(s, quem)
	if not D.CARTAS.has(carta) or not (carta in j.cartas): return {"erro": "Não tens essa carta."}
	var def: Dictionary = D.CARTAS[carta]
	if j.cartaUsada: return {"erro": "Só podes jogar uma carta de intriga por ronda."}
	var fases := ["negociacao"] if def.fase == "negociacao" else ["negociacao", "planeamento"]
	if not (s.fase in fases): return {"erro": "%s joga-se na fase de %s." % [def.nome, "negociação" if def.fase == "negociacao" else "negociação ou planeamento"]}
	var msg := ""
	match carta:
		"informador":
			var t = jog(s, alvo)
			if not t or t.id == quem: return {"erro": "Escolhe um rival."}
			var l: Array = j.efeitos.get("informador", []).duplicate(); l.append(t.id); j.efeitos.informador = l
			msg = "Quando o planeamento terminar, verás as ordens de %s." % t.nome
		"vento":
			var n = navio(s, alvo)
			if not n or n.dono != quem: return {"erro": "Escolhe um dos teus navios."}
			var l: Array = j.efeitos.get("vento", []).duplicate(); l.append(n.id); j.efeitos.vento = l
			msg = "%s ignora o mau tempo nesta ronda." % n.nome
		"contrabandista":
			j.efeitos.contrabandista = 1; msg = "Uma venda desta ronda pode ser clandestina."
		"reparacao":
			var n = navio(s, alvo)
			if not n or n.dono != quem: return {"erro": "Escolhe um dos teus navios."}
			if n.casco >= n.cascoMax: return {"erro": "Esse navio não precisa de reparação."}
			n.casco += 1; msg = "%s recuperou 1 ponto de casco." % n.nome
		"mensageiro":
			j.efeitos.mensageiro = int(j.efeitos.get("mensageiro", 0)) + 1; msg = "Podes fazer mais um acordo registado nesta ronda."
		"bandeira":
			j.efeitos.bandeira = true; msg = "As tuas interceções desta ronda ficam anónimas."
		"contacto":
			j.efeitos.contacto = true; msg = "Influenciar custa menos 1 moeda nesta ronda."
		"cartanautica":
			var livres := D.DESCOBERTAS.keys().filter(func(d): return s.descobertas[d].exploradaPor == null)
			var misterios := livres.filter(func(d): return D.DESCOBERTAS[d].misterio)
			var d = alvo if (alvo != null and alvo in livres) else (misterios[0] if misterios.size() else (livres[0] if livres.size() else null))
			j.pistas += 1
			if d:
				if not (d in j.segredosVistos): j.segredosVistos.append(d)
				var dd: Dictionary = D.DESCOBERTAS[d]
				msg = "Pista obtida. %s (%s): %s." % [dd.nome, nome_p(dd.porto), dd.desc]
			else:
				msg = "Pista obtida. Todos os locais já foram explorados."
		_:
			return {"erro": "Carta desconhecida."}
	j.cartas.remove_at(j.cartas.find(carta)); s.descarte.append(carta); j.cartaUsada = true
	registar(s, "Jogaste %s. %s" % [def.nome, msg], quem, "carta")
	return {"msg": msg}

# ---------- fase 3: planeamento ----------
# ordens: {movimentos: {navioId: porto}, acoes: [acao, acao], armazem: [{navio, depositar, levantar}]}
static func submeter_ordens(s: Dictionary, quem, ordens) -> String:
	if s.fase != "planeamento": return "Não é a fase de planeamento."
	if not (ordens is Dictionary): ordens = {}
	var mov := {}
	var movs = ordens.get("movimentos", {})
	if not (movs is Dictionary): movs = {}
	for n in navios_de(s, quem):
		var d = movs.get(n.id)
		if not d or d == n.porto or n.incapacitado:
			mov[n.id] = n.porto; continue
		if not (d in vizinhos()[n.porto]): return "%s não está ligado a %s." % [nome_p(d), nome_p(n.porto)]
		mov[n.id] = d
	var acoes := []
	for a in ordens.get("acoes", []):
		if a and acoes.size() < 2: acoes.append(a.duplicate())
	var arm: Array = ordens.get("armazem", [])
	s.ordens[quem] = {"movimentos": mov, "acoes": acoes, "armazem": arm.slice(0, 4)}
	jog(s, quem).pronto = true
	return ""

static func ordem_prioridade(s: Dictionary) -> Array:
	var n: int = s.jogadores.size()
	var r := []
	for i in n: r.append(s.jogadores[(s.prioridade + i) % n].id)
	return r

# ---------- fase 4: movimento ----------
static func fechar_planeamento(s: Dictionary) -> Dictionary:
	for j in s.jogadores:
		if not s.ordens.has(j.id): s.ordens[j.id] = {"movimentos": {}, "acoes": [], "armazem": []}
	for j in s.jogadores:
		for alvo in j.efeitos.get("informador", []):
			var o = s.ordens[alvo]
			var t = jog(s, alvo)
			var txt := " · ".join(o.acoes.map(func(a): return descrever_acao(s, a)))
			if txt == "": txt = "sem ações"
			var partes := []
			for nid in o.movimentos: partes.append("%s → %s" % [navio(s, nid).nome, nome_p(o.movimentos[nid])])
			var movs := ", ".join(partes)
			j.intel.append({"tipo": "informador", "alvo": alvo, "texto": "%s: %s. Ações: %s." % [t.nome, movs, txt]})
			registar(s, "Informador: %s planeou %s. Ações: %s." % [t.nome, movs, txt], j.id, "intel")
	s.fase = "movimento"; s.movimentos = []
	var ac = s.acontecimento if s.acontecimento else {}
	for n in s.navios:
		var dest = s.ordens[n.dono].movimentos.get(n.id, n.porto) if s.ordens.has(n.dono) else n.porto
		n.origem = n.porto; n.rota = null
		if dest != n.porto and not n.incapacitado:
			n.rota = rota_id(n.porto, dest)
			if soma_carga(n.carga) > 0:
				var st = jog(s, n.dono).stats
				if not (n.rota in st.rotasCarga): st.rotasCarga.append(n.rota)
			n.porto = dest
		var protegido: bool = n.id in jog(s, n.dono).efeitos.get("vento", [])
		var dano := 0
		if ac.get("tipo") == "tempestade" and n.rota == ac.get("rota"): dano = 1
		if ac.get("tipo") == "furacao" and n.rota and n.porto == ac.get("porto"): dano = 1
		if dano and not protegido:
			n.casco = maxi(0, n.casco - dano)
			registar(s, "%s: %s sofreu %d dano com o mau tempo." % [nome_j(s, n.dono), n.nome, dano], null, "perigo")
			if n.casco == 0: incapacitar(s, n)
		elif dano and protegido:
			registar(s, "%s: Vento Favorável protegeu %s do mau tempo." % [nome_j(s, n.dono), n.nome], n.dono, "carta")
		s.movimentos.append({"navio": n.id, "dono": n.dono, "de": n.origem, "para": n.porto})
	for quem in ordem_prioridade(s):
		var acoes: Array = s.ordens[quem].acoes
		for slot in acoes.size():
			var a = acoes[slot]
			if a.get("tipo") != "atacar": continue
			var atac = navio(s, a.get("navio"))
			var alvo = navio(s, a.get("alvoNavio"))
			var falha := _validar_ataque(s, quem, atac, alvo)
			a.resolvida = true
			if falha:
				a.resultado = "falhou: " + falha; registar(s, "Ataque falhou: " + falha, quem, "falha"); continue
			a.ok = true; a.resultado = "Interceção declarada."
			s.combates.append({"id": "c" + str(s.seqId), "atacante": quem, "navioA": atac.id, "defensor": alvo.dono, "navioD": alvo.id, "local": atac.porto if atac.porto == alvo.porto else atac.rota, "anonimo": bool(jog(s, quem).efeitos.get("bandeira", false)), "escolhas": {}, "slot": slot, "resultado": null})
			s.seqId += 1
	return s

static func _validar_ataque(s: Dictionary, quem, atac, alvo) -> String:
	if not atac or atac.dono != quem: return "navio inválido."
	if not alvo or alvo.dono == quem: return "alvo inválido."
	if atac.incapacitado or atac.casco <= 0: return "o teu navio está incapacitado."
	if alvo.incapacitado: return "o alvo já está incapacitado."
	if _tem_pacto(s, quem, alvo.dono): return "há um pacto de não agressão com %s." % nome_j(s, alvo.dono)
	var ac = s.acontecimento if s.acontecimento else {}
	var mesmo_porto: bool = atac.porto == alvo.porto
	var mesma_rota: bool = atac.rota != null and atac.rota == alvo.rota and ac.get("tipo") != "nevoeiro"
	if not mesmo_porto and not mesma_rota: return "o alvo não terminou o movimento no mesmo porto nem na mesma rota."
	if mesmo_porto and ac.get("tipo") == "patrulha" and ac.get("porto") == atac.porto and not mesma_rota: return "a patrulha real vigia %s." % nome_p(atac.porto)
	return ""

static func precisa_combate(s: Dictionary) -> bool:
	return s.combates.any(func(c): return c.resultado == null)

static func abrir_combate(s: Dictionary) -> void:
	s.fase = "combate"
	for j in s.jogadores:
		j.pronto = not s.combates.any(func(c): return c.atacante == j.id or c.defensor == j.id)

static func escolher_manobra(s: Dictionary, quem, combate_id, manobra: String) -> String:
	if s.fase != "combate": return "Não há combate a decorrer."
	var c = null
	for x in s.combates:
		if x.id == combate_id: c = x
	if not c or (c.atacante != quem and c.defensor != quem): return "Não participas neste combate."
	if not D.MANOBRAS.has(manobra): return "Manobra desconhecida."
	c.escolhas["a" if quem == c.atacante else "d"] = manobra
	var j = jog(s, quem)
	j.pronto = s.combates.filter(func(x): return x.atacante == quem or x.defensor == quem).all(func(x): return x.escolhas.get("a" if x.atacante == quem else "d") != null)
	return ""

# ---------- combate ----------
static func _dano(n: Dictionary, q: int) -> int:
	if q <= 0: return 0
	n.casco = maxi(0, n.casco - q)
	return q

static func _capturar(de: Dictionary, para: Dictionary, maximo: int) -> Array:
	var feitas := []
	for i in maximo:
		if soma_carga(para.carga) >= para.capacidade: break
		var ms := ordenar(de.carga.keys().filter(func(m): return de.carga[m] > 0), func(a, b): return D.MERCADORIAS[b].procura - D.MERCADORIAS[a].procura)
		if ms.is_empty(): break
		var m = ms[0]
		de.carga[m] -= 1
		if not de.carga[m]: de.carga.erase(m)
		para.carga[m] = int(para.carga.get(m, 0)) + 1; feitas.append(m)
	return feitas

static func _porto_seguro(s: Dictionary, n: Dictionary) -> String:
	var j = jog(s, n.dono)
	var d := distancias(n.porto)
	var seguros := D.PORTOS.keys().filter(func(p): return p in j.entrepostos or j.influencia[p] > 0)
	if seguros.is_empty(): return n.porto
	return ordenar(seguros, func(a, b):
		if d[a] != d[b]: return d[a] - d[b]
		return -1 if a < b else (1 if a > b else 0))[0]

static func incapacitar(s: Dictionary, n: Dictionary) -> void:
	n.incapacitado = s.ronda
	var j = jog(s, n.dono)
	var destino := _porto_seguro(s, n)
	if destino != n.porto: s.movimentos.append({"navio": n.id, "dono": n.dono, "de": n.porto, "para": destino, "recuo": true})
	n.porto = destino; n.casco = 1
	var rec: int = D.CUSTOS.recuperacao
	if j.dinheiro >= rec: j.dinheiro -= rec
	else:
		j.divida += rec - j.dinheiro; j.dinheiro = 0
	registar(s, "%s: %s ficou incapacitado e regressou a %s (custo de recuperação %d)." % [j.nome, n.nome, nome_p(destino), rec], null, "perigo")

static func resolver_combate(s: Dictionary, c: Dictionary) -> Dictionary:
	var A = navio(s, c.navioA)
	var Dn = navio(s, c.navioD)
	var ja = jog(s, c.atacante)
	var jd = jog(s, c.defensor)
	var ma: String = c.escolhas.get("a") if c.escolhas.get("a") else "bombardear"
	var md: String = c.escolhas.get("d") if c.escolhas.get("d") else "manobrar"
	c.escolhas.a = ma; c.escolhas.d = md
	if A.incapacitado or Dn.incapacitado:
		c.resultado = {"texto": "O confronto não aconteceu: um dos navios já estava incapacitado.", "vencedor": null}
		return c
	var bonus_a := 1 if A.artilharia > Dn.artilharia else 0
	var bonus_d := 1 if Dn.artilharia > A.artilharia else 0
	var dA := 0
	var dD := 0
	var texto := ""
	var vencedor := ""
	var captura := []
	match ma + "/" + md:
		"bombardear/bombardear":
			dA = 1 + bonus_d; dD = 1 + bonus_a; texto = "Troca de bordadas: ambos sofrem danos."
		"bombardear/manobrar": texto = "O defensor manobrou e o bombardeamento falhou."
		"bombardear/abordar":
			dD = 2 + bonus_a; texto = "O defensor tentou abordar e foi apanhado pelos canhões."
		"bombardear/retirar":
			dD = 1 + bonus_a; texto = "O defensor fugiu, mas sofreu um tiro."
		"manobrar/bombardear": texto = "O atacante manobrou e evitou os canhões."
		"manobrar/manobrar": texto = "Os dois navios manobraram sem efeito."
		"manobrar/abordar": texto = "O atacante evitou a abordagem."
		"manobrar/retirar": texto = "Os navios separaram-se."
		"abordar/bombardear":
			dA = 2 + bonus_d; texto = "A abordagem foi recebida a tiro: o atacante sofre 2 danos."
		"abordar/manobrar": texto = "O defensor esquivou-se e a abordagem falhou."
		"abordar/abordar":
			if A.tripulacao > Dn.tripulacao:
				captura = _capturar(Dn, A, 2); vencedor = "a"; texto = "Combate corpo a corpo: a tripulação atacante venceu."
			elif Dn.tripulacao > A.tripulacao:
				dA = 1; vencedor = "d"; texto = "Combate corpo a corpo: a tripulação defensora repeliu a abordagem."
			else:
				texto = "Combate corpo a corpo equilibrado: ninguém cede."
		"abordar/retirar": texto = "O defensor escapou antes da abordagem."
		"retirar/bombardear":
			dA = 1 + bonus_d; texto = "O atacante retirou-se debaixo de fogo."
		_: texto = "O atacante desistiu e os navios separaram-se."
	_dano(A, dA); _dano(Dn, dD)
	if vencedor == "":
		if dD > 0 and dA == 0: vencedor = "a"
		elif dA > 0 and dD == 0: vencedor = "d"
	if Dn.casco == 0 and A.casco > 0:
		captura.append_array(_capturar(Dn, A, 1)); vencedor = "a"
	if A.casco == 0 and Dn.casco > 0:
		captura.append_array(_capturar(A, Dn, 1)); vencedor = "d"
	if vencedor != "":
		var jv = ja if vencedor == "a" else jd
		var jp = jd if vencedor == "a" else ja
		if not (jp.id in jv.stats.vitorias): jv.stats.vitorias.append(jp.id)
		if not jv.stats.primeiraVitoria:
			jv.stats.primeiraVitoria = true; jv.prestigio += 1; texto += " Primeira vitória naval de %s: +1 prestígio." % jv.nome
	if captura.size(): texto += " Capturou: %s." % ", ".join(captura.map(func(m): return nome_m(m)))
	var nome_atac: String = "Um navio sem bandeira" if c.anonimo else ja.nome
	c.resultado = {"texto": texto, "vencedor": ja.id if vencedor == "a" else (jd.id if vencedor == "d" else null), "danoA": dA, "danoD": dD, "manobraA": ma, "manobraD": md, "captura": captura}
	registar(s, "Combate: %s (%s) contra %s (%s). %s%s" % [nome_atac, D.MANOBRAS[ma].nome, jd.nome, D.MANOBRAS[md].nome, texto, (" O atacante era %s." % ja.nome) if c.anonimo else ""], null, "combate")
	if Dn.casco == 0: incapacitar(s, Dn)
	if A.casco == 0: incapacitar(s, A)
	if s.ordens.has(c.atacante) and c.slot < s.ordens[c.atacante].acoes.size():
		s.ordens[c.atacante].acoes[c.slot].resultado = "Combate contra %s: %s" % [jd.nome, texto]
	return c

# ---------- fase 5: resolução ----------
const ESTAGIOS = [["contrato"], ["vender", "comprar"], ["__armazem"], ["explorar"], ["influenciar", "investir"], ["reparar", "recrutar"], ["espiar"]]

static func resolver(s: Dictionary) -> Dictionary:
	for c in s.combates:
		if c.resultado == null: resolver_combate(s, c)
	s.fase = "resolucao"
	var ordem := ordem_prioridade(s)
	s._primeiroContrato = false
	for est in ESTAGIOS:
		if est[0] == "__armazem":
			for q in ordem:
				for t in s.ordens[q].get("armazem", []): _executar_armazem(s, q, t)
			continue
		for slot in [0, 1]:
			for quem in ordem:
				var acoes: Array = s.ordens[quem].acoes
				if slot >= acoes.size(): continue
				var a = acoes[slot]
				if not a or a.get("resolvida") or not (a.get("tipo") in est): continue
				a.resolvida = true
				var r := _executar_acao(s, quem, a)
				if r[0]:
					a.resultado = r[1]; a.ok = true; registar(s, r[1], quem, "acao")
				else:
					a.resultado = "Falhou: " + r[1]; a.ok = false; registar(s, "%s falhou: %s" % [descrever_acao(s, a), r[1]], quem, "falha")
	for q in ordem:
		for a in s.ordens[q].acoes:
			if not a.get("resolvida"):
				a.resolvida = true; a.ok = false; a.resultado = "Falhou: ação inválida."
	s.resumo = _resumo_ronda(s)
	for j in s.jogadores: j.pronto = j.bot
	return s

static func _navio_no_porto(s: Dictionary, quem, id) -> Array: # [navio|null, erro]
	var n = navio(s, id)
	if not n or n.dono != quem: return [null, "navio inválido."]
	if n.incapacitado: return [null, "%s está incapacitado." % n.nome]
	return [n, ""]

static func _pagar(j: Dictionary, v: int) -> String:
	if j.dinheiro < v: return "faltam moedas (precisas de %d)." % v
	j.dinheiro -= v
	return ""

static func _receber(j: Dictionary, v: int) -> void:
	var paga := mini(j.divida, v)
	j.divida -= paga; j.dinheiro += v - paga

static func _qtd(a: Dictionary) -> int:
	var q = a.get("qtd")
	return maxi(1, int(floor(float(q)))) if q else 3

# Devolve [ok: bool, texto: String].
static func _executar_acao(s: Dictionary, quem, a: Dictionary) -> Array:
	var j = jog(s, quem)
	var tipo = a.get("tipo")
	var r: Array
	var n
	if tipo in ["comprar", "vender", "investir", "explorar", "influenciar", "reparar", "recrutar", "contrato"]:
		r = _navio_no_porto(s, quem, a.get("navio"))
		if r[0] == null: return [false, r[1]]
		n = r[0]
	match tipo:
		"comprar":
			var p: String = n.porto
			var m = a.get("merc")
			if D.PORTOS[p].produz != m: return [false, "%s não produz %s." % [nome_p(p), nome_m(m)]]
			var preco: int = D.MERCADORIAS[m].origem
			var q := mini(mini(_qtd(a), 3), mini(s.mercado[p].stock, n.capacidade - soma_carga(n.carga)))
			if q <= 0: return [false, "o porto esgotou o stock." if s.mercado[p].stock <= 0 else "o porão está cheio."]
			var desconto: bool = p in j.entrepostos and not j.descontoUsado.get(p, false)
			var custo := func(qq: int) -> int: return maxi(qq, qq * preco - (1 if desconto else 0))
			while q > 0 and custo.call(q) > j.dinheiro: q -= 1
			if q <= 0: return [false, "faltam moedas (cada unidade custa %d)." % preco]
			var total: int = custo.call(q)
			j.dinheiro -= total
			if desconto: j.descontoUsado[p] = true
			s.mercado[p].stock -= q; n.carga[m] = int(n.carga.get(m, 0)) + q
			return [true, "Compraste %d %s em %s por %d moedas%s." % [q, nome_m(m), nome_p(p), total, " (desconto do entreposto)" if desconto else ""]]
		"vender":
			var p: String = n.porto
			var m = a.get("merc")
			var tem := int(n.carga.get(m, 0))
			if not tem: return [false, "%s não leva %s." % [n.nome, nome_m(m)]]
			var clandestina := false
			var cap := procura_restante(s, p, m)
			if not (m in D.PORTOS[p].procura) or (a.get("clandestina") and j.efeitos.get("contrabandista")):
				if j.efeitos.get("contrabandista") and D.PORTOS[p].produz != m:
					clandestina = true; cap = 3
				else:
					return [false, "%s não procura %s." % [nome_p(p), nome_m(m)]]
			var q := mini(mini(_qtd(a), 3), mini(tem, cap))
			if q <= 0: return [false, "a procura de %s em %s esgotou nesta ronda." % [nome_m(m), nome_p(p)]]
			var preco: int = D.MERCADORIAS[m].procura if clandestina else preco_venda(s, p, m)
			n.carga[m] -= q
			if not n.carga[m]: n.carga.erase(m)
			if not clandestina: s.mercado[p].vendido[m] = int(s.mercado[p].vendido.get(m, 0)) + q
			else:
				j.efeitos.contrabandista = 0; j.stats.clandestinas += 1
			_receber(j, q * preco)
			return [true, "Vendeste %d %s em %s por %d moedas%s." % [q, nome_m(m), nome_p(p), q * preco, " (venda clandestina)" if clandestina else ""]]
		"investir":
			var p: String = n.porto
			if p in j.entrepostos: return [false, "já tens um entreposto em %s." % nome_p(p)]
			if j.entrepostos.size() >= D.LIMITES.entrepostos: return [false, "já tens dois entrepostos."]
			if j.influencia[p] < 1 and not (p in j.licencas): return [false, "precisas de 1 influência ou de uma licença em %s." % nome_p(p)]
			var e := _pagar(j, D.CUSTOS.entreposto)
			if e: return [false, e]
			j.entrepostos.append(p); j.armazens[p] = {}
			return [true, "Construíste um entreposto em %s." % nome_p(p)]
		"explorar":
			var local = a.get("local")
			if not D.DESCOBERTAS.has(local): return [false, "local desconhecido."]
			var d: Dictionary = D.DESCOBERTAS[local]
			if d.porto != n.porto: return [false, "%s fica em %s." % [d.nome, nome_p(d.porto)]]
			if s.descobertas[local].exploradaPor != null: return [false, "%s já foi explorado." % d.nome]
			var req: Dictionary = d.requisito
			if req.get("pista") and j.pistas < req.pista: return [false, "precisas de uma pista."]
			if req.get("mercadoria") and not (int(n.carga.get(req.mercadoria, 0)) > 0): return [false, "precisas de levar 1 %s." % nome_m(req.mercadoria)]
			if req.get("moedas"):
				var e := _pagar(j, req.moedas)
				if e: return [false, e]
			if req.get("mercadoria"):
				n.carga[req.mercadoria] -= 1
				if not n.carga[req.mercadoria]: n.carga.erase(req.mercadoria)
			if req.get("pista"): j.pistas -= req.pista
			s.descobertas[local].exploradaPor = quem; j.descobertas.append(local)
			var rec: Dictionary = d.recompensa
			var ganhos := []
			if rec.get("moedas"):
				_receber(j, rec.moedas); ganhos.append("%d moedas" % rec.moedas)
			if rec.get("carta"):
				for i in rec.carta:
					var c = comprar_carta(s, j)
					if c: ganhos.append("carta " + D.CARTAS[c].nome)
			if rec.get("pista"):
				j.pistas += rec.pista; ganhos.append("1 pista")
			if rec.get("prestigio"):
				j.prestigio += rec.prestigio; ganhos.append("%d prestígio" % rec.prestigio)
			if rec.get("artefacto"):
				j.artefactos.append(rec.artefacto); ganhos.append("artefacto " + rec.artefacto)
			if rec.get("carga"):
				for m in rec.carga:
					var t := mini(rec.carga[m], n.capacidade - soma_carga(n.carga))
					if t > 0:
						n.carga[m] = int(n.carga.get(m, 0)) + t; ganhos.append("%d %s" % [t, nome_m(m)])
			registar(s, "%s explorou %s." % [j.nome, d.nome], null, "descoberta")
			return [true, "Exploraste %s: %s." % [d.nome, ", ".join(ganhos)]]
		"influenciar":
			var p: String = n.porto
			if j.influencia[p] >= D.LIMITES.influencia: return [false, "já tens influência máxima em %s." % nome_p(p)]
			var custo := maxi(0, D.CUSTOS.influenciar + D.EQUILIBRIO.influenciaProgressiva * j.influencia[p] - (1 if j.efeitos.get("contacto") else 0))
			var e := _pagar(j, custo)
			if e: return [false, e]
			j.influencia[p] += 1
			return [true, "Influência em %s sobe para %d (%d moedas)." % [nome_p(p), j.influencia[p], custo]]
		"espiar":
			var t = jog(s, a.get("alvo"))
			if not t or t.id == quem: return [false, "alvo inválido."]
			var e := _pagar(j, D.CUSTOS.espiar)
			if e: return [false, e]
			var partes := []
			for nv in navios_de(s, t.id):
				var cs := []
				for m in nv.carga: cs.append("%d %s" % [nv.carga[m], nome_m(m)])
				partes.append("%s em %s: %s" % [nv.nome, nome_p(nv.porto), ", ".join(cs) if cs.size() else "vazio"])
			var carta: String = D.CARTAS[t.cartas[int(floor(rnd(s) * t.cartas.size()))]].nome if t.cartas.size() else "nenhuma"
			var txt := "%s tem %d moedas%s, %d carta(s) (uma delas: %s). %s." % [t.nome, t.dinheiro, (" e %d de dívida" % t.divida) if t.divida else "", t.cartas.size(), carta, "; ".join(partes)]
			j.intel.append({"tipo": "espiar", "alvo": t.id, "texto": txt})
			return [true, "Espionagem: " + txt]
		"reparar":
			if n.casco >= n.cascoMax: return [false, "%s não tem danos." % n.nome]
			var custo: int = 1 if n.porto == "BF" else D.CUSTOS.reparar
			var e := _pagar(j, custo)
			if e: return [false, e]
			var antes: int = n.casco
			n.casco = mini(n.cascoMax, n.casco + 2)
			return [true, "%s reparado: casco %d → %d (%d moedas)." % [n.nome, antes, n.casco, custo]]
		"recrutar":
			var m = a.get("melhoria")
			if not D.CUSTOS.recrutar.has(m): return [false, "escolhe o que recrutar."]
			var def: Dictionary = D.CUSTOS.recrutar[m]
			var custo: int = def.custo - (1 if n.porto == "BF" and m != "tripulacao" else 0)
			if m == "navio" and navios_de(s, quem).size() >= D.LIMITES.navios: return [false, "já tens dois navios."]
			if m == "artilharia" and n.artilharia >= D.LIMITES.artilharia: return [false, "artilharia no máximo."]
			if m == "casco" and n.cascoMax >= D.LIMITES.cascoMax: return [false, "casco no máximo."]
			if m == "tripulacao" and n.tripulacao >= D.LIMITES.tripulacao: return [false, "tripulação no máximo."]
			if m == "porao" and n.capacidade >= D.LIMITES.carga: return [false, "porão no máximo."]
			var e := _pagar(j, custo)
			if e: return [false, e]
			if m == "navio":
				var nn := criar_navio(s, quem, n.porto)
				return [true, "Nova escuna (%s) em %s por %d moedas." % [nn.nome, nome_p(n.porto), custo]]
			if m == "artilharia": n.artilharia += 1
			if m == "casco":
				n.cascoMax += 1; n.casco = mini(n.cascoMax, n.casco + 1)
			if m == "tripulacao": n.tripulacao += 1
			if m == "porao": n.capacidade += 1
			return [true, "%s em %s por %d moedas." % [def.nome, n.nome, custo]]
		"contrato":
			var c = contrato_def(a.get("contrato"))
			if not c or not (c.id in s.contratosVisiveis): return [false, "esse contrato já não está disponível."]
			if c.porto != n.porto: return [false, "o contrato é para entregar em %s." % nome_p(c.porto)]
			var arm: Dictionary = j.armazens.get(n.porto, {})
			var mc: String = c.mercadoria
			var tem := int(n.carga.get(mc, 0)) + int(arm.get(mc, 0))
			if tem < c.qtd: return [false, "precisas de %d %s." % [c.qtd, nome_m(mc)]]
			var falta: int = c.qtd
			var do_navio := mini(falta, int(n.carga.get(mc, 0)))
			n.carga[mc] = int(n.carga.get(mc, 0)) - do_navio
			if not n.carga[mc]: n.carga.erase(mc)
			falta -= do_navio
			if falta:
				arm[mc] -= falta
				if not arm[mc]: arm.erase(mc)
			_receber(j, c.moedas); j.prestigio += c.prestigio
			j.stats.contratos += 1
			if not (c.porto in j.stats.contratosPortos): j.stats.contratosPortos.append(c.porto)
			var extras := []
			if c.prestigio: extras.append("+%d prestígio" % c.prestigio)
			if c.porto in j.entrepostos and not (c.porto in j.stats.entrepostoContrato):
				j.stats.entrepostoContrato.append(c.porto); j.prestigio += 1; extras.append("+1 prestígio do entreposto")
			if s.acontecimento and s.acontecimento.get("tipo") == "regata" and not s._primeiroContrato:
				s._primeiroContrato = true; j.prestigio += 1; extras.append("+1 prestígio da regata")
			s.contratosVisiveis = s.contratosVisiveis.filter(func(x): return x != c.id)
			s.contratosFeitos.append({"id": c.id, "jogador": quem, "ronda": s.ronda})
			if s.baralhoContratos.size(): s.contratosVisiveis.append(s.baralhoContratos.pop_front())
			registar(s, "%s cumpriu o contrato público de %d %s para %s." % [j.nome, c.qtd, nome_m(mc), nome_p(c.porto)], null, "contrato")
			return [true, "Contrato cumprido em %s: +%d moedas%s." % [nome_p(c.porto), c.moedas, (", " + ", ".join(extras)) if extras.size() else ""]]
	return [false, "ação desconhecida."]

static func _executar_armazem(s: Dictionary, quem, t: Dictionary) -> void:
	var j = jog(s, quem)
	var n = navio(s, t.get("navio"))
	if not n or n.dono != quem or n.incapacitado or not (n.porto in j.entrepostos): return
	if not j.armazens.has(n.porto): j.armazens[n.porto] = {}
	var arm: Dictionary = j.armazens[n.porto]
	var lev: Dictionary = t.get("levantar", {})
	for m in lev:
		var q := mini(int(lev[m]), mini(int(arm.get(m, 0)), n.capacidade - soma_carga(n.carga)))
		if q <= 0: continue
		arm[m] -= q
		if not arm[m]: arm.erase(m)
		n.carga[m] = int(n.carga.get(m, 0)) + q
		registar(s, "Levantaste %d %s do entreposto de %s." % [q, nome_m(m), nome_p(n.porto)], quem, "acao")
	var dep: Dictionary = t.get("depositar", {})
	for m in dep:
		var q := mini(int(dep[m]), mini(int(n.carga.get(m, 0)), D.LIMITES.armazem - soma_carga(arm)))
		if q <= 0: continue
		n.carga[m] -= q
		if not n.carga[m]: n.carga.erase(m)
		arm[m] = int(arm.get(m, 0)) + q
		registar(s, "Guardaste %d %s no entreposto de %s." % [q, nome_m(m), nome_p(n.porto)], quem, "acao")

static func descrever_acao(s: Dictionary, a: Dictionary) -> String:
	match a.get("tipo"):
		"comprar": return "Comprar %d %s" % [int(a.get("qtd")) if a.get("qtd") else 3, nome_m(a.get("merc"))]
		"vender": return "Vender %d %s%s" % [int(a.get("qtd")) if a.get("qtd") else 3, nome_m(a.get("merc")), " (clandestina)" if a.get("clandestina") else ""]
		"investir": return "Construir entreposto"
		"explorar": return "Explorar " + (D.DESCOBERTAS[a.local].nome if D.DESCOBERTAS.has(a.get("local")) else "")
		"influenciar": return "Influenciar"
		"espiar": return "Espiar " + nome_j(s, a.get("alvo"))
		"atacar":
			var t = navio(s, a.get("alvoNavio"))
			return "Atacar " + (nome_j(s, t.dono) if t else "?")
		"reparar": return "Reparar"
		"recrutar": return "Recrutar: " + (D.CUSTOS.recrutar[a.melhoria].nome if D.CUSTOS.recrutar.has(a.get("melhoria")) else "")
		"contrato":
			var c = contrato_def(a.get("contrato"))
			return "Contrato %d %s → %s" % [c.qtd, nome_m(c.mercadoria), nome_p(c.porto)] if c else "Contrato"
	return str(a.get("tipo"))

static func _resumo_ronda(s: Dictionary) -> Dictionary:
	var combates := []
	for c in s.combates:
		var x: Dictionary = c.duplicate(true)
		x.atacanteNome = nome_j(s, c.atacante); x.defensorNome = nome_j(s, c.defensor)
		combates.append(x)
	var acoes := {}
	for j in s.jogadores:
		var l := []
		for a in (s.ordens[j.id].acoes if s.ordens.has(j.id) else []):
			l.append({"texto": descrever_acao(s, a), "ok": a.get("ok"), "resultado": a.get("resultado")})
		acoes[j.id] = l
	return {"ronda": s.ronda, "combates": combates, "acoes": acoes}

# ---------- fase 6: fim da ronda ----------
static func fim_ronda(s: Dictionary) -> Dictionary:
	s.fase = "fim"
	s.prioridade = (s.prioridade + 1) % s.jogadores.size()
	if s.ronda >= s.rondasTotal: return _terminar(s)
	return iniciar_ronda(s)

# ---------- pontuação ----------
static func lideres(s: Dictionary) -> Dictionary:
	var r := {}
	for p in D.PORTOS:
		var mx := 0
		var quem := []
		for j in s.jogadores:
			var v: int = j.influencia[p]
			if v > mx:
				mx = v; quem = [j.id]
			elif v == mx and v > 0: quem.append(j.id)
		r[p] = quem[0] if mx >= 1 and quem.size() == 1 else null
	return r

static func _conta_lider(lid: Dictionary, id) -> int:
	var c := 0
	for p in lid:
		if lid[p] == id: c += 1
	return c

static func missao_cumprida(s: Dictionary, j: Dictionary) -> Dictionary:
	var st: Dictionary = j.stats
	var liderados := _conta_lider(lideres(s), j.id)
	var com_infl := 0
	for p in j.influencia:
		if j.influencia[p] >= 1: com_infl += 1
	match j.missao:
		"sombras": return {"ok": st.contratosPortos.size() >= D.EQUILIBRIO.sombrasPortos and st.clandestinas >= 1, "progresso": "%d/%d portos com contratos · %d/1 venda clandestina" % [st.contratosPortos.size(), D.EQUILIBRIO.sombrasPortos, mini(1, st.clandestinas)]}
		"diplomata": return {"ok": com_infl >= D.EQUILIBRIO.diplomataPortos and st.acordos >= 1, "progresso": "%d/%d portos com influência · %d/1 acordo registado" % [com_infl, D.EQUILIBRIO.diplomataPortos, mini(1, st.acordos)]}
		"corsario":
			var op := navios_de(s, j.id).any(func(n): return not n.incapacitado and n.casco > 0)
			return {"ok": st.vitorias.size() >= D.EQUILIBRIO.corsarioVitorias and op, "progresso": "%d/%d vitórias contra rivais diferentes · %s" % [st.vitorias.size(), D.EQUILIBRIO.corsarioVitorias, "navio operacional" if op else "sem navio operacional"]}
		"cartografo": return {"ok": j.descobertas.size() >= 3 and j.artefactos.size() >= 1, "progresso": "%d/3 descobertas · %d/1 artefacto" % [j.descobertas.size(), mini(1, j.artefactos.size())]}
		"senhor": return {"ok": j.entrepostos.size() >= 2 and liderados >= D.EQUILIBRIO.senhorPortos, "progresso": "%d/2 entrepostos · %d/%d portos liderados" % [j.entrepostos.size(), liderados, D.EQUILIBRIO.senhorPortos]}
		"rotas": return {"ok": st.rotasCarga.size() >= 4 and st.contratos >= D.EQUILIBRIO.rotasContratos, "progresso": "%d/4 rotas com carga · %d/%d contratos" % [st.rotasCarga.size(), st.contratos, D.EQUILIBRIO.rotasContratos]}
	return {"ok": false, "progresso": ""}

static func pontuacao(s: Dictionary, j: Dictionary) -> Dictionary:
	var lid := lideres(s)
	var liquido: int = j.dinheiro - j.divida
	var m := missao_cumprida(s, j)
	var p := {
		"prestigio": mini(10, j.prestigio),
		"entrepostos": mini(4, j.entrepostos.size() * 2),
		"politica": mini(4, _conta_lider(lid, j.id)),
		"missao": 4 if m.ok else 0,
		"dinheiro": maxi(0, mini(4, floori(float(liquido) / D.EQUILIBRIO.moedasPorPL))),
		"descobertas": mini(4, j.descobertas.size() + (1 if j.artefactos.size() else 0)),
		"contratos": mini(4, j.stats.contratos),
	}
	var t := 0
	for k in p: t += p[k]
	p.total = t
	return p

static func classificacao(s: Dictionary) -> Array:
	var linhas := []
	for j in s.jogadores:
		var infl := 0
		for p in j.influencia: infl += j.influencia[p]
		linhas.append({"id": j.id, "nome": j.nome, "companhia": j.companhia, "pontos": pontuacao(s, j), "missao": j.missao, "missaoOk": missao_cumprida(s, j).ok, "influenciaTotal": infl, "moedas": j.dinheiro - j.divida})
	linhas = ordenar(linhas, func(a, b):
		if a.pontos.total != b.pontos.total: return b.pontos.total - a.pontos.total
		if a.missaoOk != b.missaoOk: return int(b.missaoOk) - int(a.missaoOk)
		if a.influenciaTotal != b.influenciaTotal: return b.influenciaTotal - a.influenciaTotal
		return b.moedas - a.moedas)
	var pos := 1
	for i in linhas.size():
		var l: Dictionary = linhas[i]
		var prev = linhas[i - 1] if i > 0 else null
		if prev and prev.pontos.total == l.pontos.total and prev.missaoOk == l.missaoOk and prev.influenciaTotal == l.influenciaTotal and prev.moedas == l.moedas: l.posicao = prev.posicao
		else: l.posicao = pos
		pos += 1
	return linhas

static func _terminar(s: Dictionary) -> Dictionary:
	s.fase = "terminado"
	s.resultado = classificacao(s)
	var venc := []
	for l in s.resultado:
		if l.posicao == 1: venc.append(l.nome)
	registar(s, ("Vitória partilhada: %s." % " e ".join(venc)) if venc.size() > 1 else ("%s vence o Sol das Caraíbas!" % venc[0]), null, "fim")
	return s

# ---------- vistas ----------
static func vista_publica(s: Dictionary) -> Dictionary:
	var lid := lideres(s)
	var jogadores := []
	for j in s.jogadores:
		jogadores.append({
			"id": j.id, "nome": j.nome, "companhia": j.companhia, "bot": j.bot, "pronto": j.pronto, "prestigio": j.prestigio,
			"influencia": j.influencia, "entrepostos": j.entrepostos, "cartas": j.cartas.size(), "descobertas": j.descobertas.size(),
			"artefactos": j.artefactos, "contratos": j.stats.contratos, "navios": navios_de(s, j.id).size(),
			"pontosPublicos": mini(10, j.prestigio) + mini(4, j.entrepostos.size() * 2) + mini(4, _conta_lider(lid, j.id)) + mini(4, j.stats.contratos) + mini(4, j.descobertas.size() + (1 if j.artefactos.size() else 0)),
		})
	var navios := []
	for n in s.navios:
		navios.append({"id": n.id, "dono": n.dono, "tipo": n.tipo, "nome": n.nome, "porto": n.porto, "origem": n.origem, "rota": n.rota, "casco": n.casco, "cascoMax": n.cascoMax, "incapacitado": bool(n.incapacitado), "carregado": soma_carga(n.carga) > 0})
	var mercado := {}
	for p in D.PORTOS:
		var procura := {}
		for m in D.PORTOS[p].procura: procura[m] = {"preco": preco_venda(s, p, m), "restante": procura_restante(s, p, m)}
		mercado[p] = {"stock": s.mercado[p].stock, "procura": procura}
	var descobertas := {}
	for d in s.descobertas: descobertas[d] = {"exploradaPor": s.descobertas[d].exploradaPor}
	var combates := []
	for c in s.combates:
		combates.append({"id": c.id, "atacante": null if c.anonimo and c.resultado == null else c.atacante, "defensor": c.defensor, "navioA": c.navioA, "navioD": c.navioD, "local": c.local, "resultado": c.resultado, "anonimo": c.anonimo})
	var acordos := []
	for a in s.acordos:
		if a.estado == "aceite" and a.ronda == s.ronda: acordos.append({"de": a.de, "para": a.para, "pacto": a.pacto})
	var resultado = null
	if s.fase == "terminado":
		resultado = []
		for l in s.resultado:
			var x: Dictionary = l.duplicate(); x.missaoNome = D.MISSOES[l.missao].nome; resultado.append(x)
	return {
		"modo": s.modo, "ronda": s.ronda, "rondasTotal": s.rondasTotal, "fase": s.fase, "acontecimento": s.acontecimento,
		"prioridade": ordem_prioridade(s), "jogadores": jogadores, "navios": navios, "mercado": mercado, "lideres": lid,
		"descobertas": descobertas, "contratos": s.contratosVisiveis.map(func(id): return contrato_def(id)),
		"contratosFeitos": s.contratosFeitos, "movimentos": s.movimentos, "combates": combates, "acordosPublicos": acordos,
		"registo": s.registo.slice(-40), "resultado": resultado,
	}

static func vista_jogador(s: Dictionary, id) -> Variant:
	var j = jog(s, id)
	if not j: return null
	var v := vista_publica(s)
	var missao: Dictionary = {"id": j.missao}
	missao.merge(D.MISSOES[j.missao]); missao.merge(missao_cumprida(s, j))
	v.eu = {
		"id": j.id, "nome": j.nome, "companhia": j.companhia, "dinheiro": j.dinheiro, "divida": j.divida, "prestigio": j.prestigio,
		"influencia": j.influencia, "entrepostos": j.entrepostos, "armazens": j.armazens, "licencas": j.licencas, "cartas": j.cartas,
		"missao": missao, "pistas": j.pistas, "artefactos": j.artefactos, "descobertas": j.descobertas, "segredosVistos": j.segredosVistos,
		"efeitos": j.efeitos, "cartaUsada": j.cartaUsada, "acordosRonda": j.acordosRonda, "limiteAcordos": limite_acordos(j),
		"pronto": j.pronto, "intel": j.intel, "registo": j.registo.slice(-40), "pontos": pontuacao(s, j), "stats": j.stats,
		"ordens": s.ordens.get(id),
	}
	v.meusNavios = navios_de(s, id).map(func(n): return n.duplicate(true))
	v.acordos = s.acordos.filter(func(a): return (a.de == id or a.para == id) and a.ronda == s.ronda)
	var mc := []
	for c in s.combates:
		if c.atacante != id and c.defensor != id: continue
		var atac: bool = c.atacante == id
		mc.append({"id": c.id, "papel": "atacante" if atac else "defensor", "adversario": c.defensor if atac else (null if c.anonimo and c.resultado == null else c.atacante),
			"meuNavio": c.navioA if atac else c.navioD, "outroNavio": c.navioD if atac else c.navioA, "escolha": c.escolhas.get("a" if atac else "d"), "resultado": c.resultado})
	v.meusCombates = mc
	v.resumoMeu = s.resumo.acoes.get(id) if s.resumo else null
	return v
