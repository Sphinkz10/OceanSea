# Bots heurísticos (tradução fiel de shared/bots.js). Não fazem batota: usam a vista do próprio jogador
# e a posição pública dos navios, tal como um jogador humano.
class_name Bots
extends RefCounted

const D = preload("res://regras/dados.gd")
const Mo = preload("res://regras/motor.gd")
const BOT_COMERCIO := 2.0
const BOT_RESERVA := 8
const BOT_MULTA := 6.0

# Igual ao JS: (r * 1103515245 + 12345) & 0x7fffffff, calculado em vírgula flutuante como o JS faz.
static func _rand(bot: Dictionary) -> float:
	var x: float = float(bot.r) * 1103515245.0 + 12345.0
	bot.r = int(x) & 0x7fffffff
	return float(bot.r) / float(0x7fffffff)

static func perfil_bot(s: Dictionary, id: String) -> Dictionary:
	var j = Mo.jog(s, id)
	if not j.has("_bot"):
		j._bot = {"r": (int(s.seed) + id.length() * 7919 + id.unicode_at(id.length() - 1) * 31) & 0x7fffffff, "agressivo": 0.0}
	if not j._bot.agressivo: j._bot.agressivo = 0.7 if j.missao == "corsario" else 0.12
	return j._bot

static func _melhor_destino(s: Dictionary, porto: String, merc: String, alcance := 2) -> float:
	var d := Mo.distancias(porto)
	var melhor := 0.0
	for p in D.PORTOS:
		if d.get(p, -1) >= 1 and d[p] <= alcance and merc in D.PORTOS[p].procura:
			melhor = maxf(melhor, Mo.preco_venda(s, p, merc) - (d[p] - 1) * 0.8)
	return melhor

static func _valor_pl(s: Dictionary) -> float:
	return 4.0 + (float(s.ronda) / float(s.rondasTotal)) * 4.0

static func _contratos_visiveis(s: Dictionary) -> Array:
	return s.contratosVisiveis.map(func(id): return Mo.contrato_def(id))

static func _max_infl(jogs: Array, p: String) -> int:
	var m: int = -999999
	for x in jogs: m = maxi(m, int(x.influencia[p]))
	return m

static func candidatos(s: Dictionary, j: Dictionary, n: Dictionary, dest: String, bot: Dictionary, cash: int) -> Array:
	var c := []
	var fim: int = s.rondasTotal - s.ronda
	var vpl := _valor_pl(s)
	var livre: int = n.capacidade - Mo.soma_carga(n.carga)
	# contratos
	for id in s.contratosVisiveis:
		var k = Mo.contrato_def(id)
		var tem := int(n.carga.get(k.mercadoria, 0)) + int(j.armazens.get(dest, {}).get(k.mercadoria, 0))
		if k.porto == dest and tem >= k.qtd:
			var v: float = k.moedas + k.prestigio * vpl + (vpl if j.stats.contratos < 4 else 0.0)
			if j.missao == "rotas" or j.missao == "sombras": v += 4
			if j.missao == "sombras" and not (dest in j.stats.contratosPortos): v += 5
			c.append({"v": v, "a": {"tipo": "contrato", "navio": n.id, "contrato": id}, "ganho": k.moedas})
	# vender
	for m in n.carga:
		var q: int = n.carga[m]
		if m in D.PORTOS[dest].procura:
			var qq := mini(mini(q, 3), Mo.procura_restante(s, dest, m))
			var reservado := _contratos_visiveis(s).any(func(k): return k.mercadoria == m and q >= k.qtd and Mo.distancias(dest).get(k.porto, 99) <= 1 and k.porto != dest)
			if qq > 0: c.append({"v": qq * Mo.preco_venda(s, dest, m) * (0.4 if reservado else 1.0), "a": {"tipo": "vender", "navio": n.id, "merc": m, "qtd": qq}, "ganho": qq * Mo.preco_venda(s, dest, m)})
		elif "contrabandista" in j.cartas and not j.cartaUsada and D.PORTOS[dest].produz != m:
			var qq := mini(q, 3)
			c.append({"v": qq * D.MERCADORIAS[m].procura * 0.9 + (10 if j.missao == "sombras" and not j.stats.clandestinas else 0), "a": {"tipo": "vender", "navio": n.id, "merc": m, "qtd": qq, "clandestina": true}, "carta": "contrabandista", "ganho": qq * D.MERCADORIAS[m].procura})
	# comprar
	var prod: String = D.PORTOS[dest].produz
	if livre > 0 and fim >= 1:
		var preco: int = D.MERCADORIAS[prod].origem
		var q := mini(mini(3, livre), mini(floori(float(cash) / preco), s.mercado[dest].stock))
		var margem := _melhor_destino(s, dest, prod) - preco
		var alvo = null
		for k in _contratos_visiveis(s):
			if k.mercadoria == prod:
				alvo = k; break
		var v := q * margem * (BOT_COMERCIO if fim >= 2 else 1.0)
		if alvo and q >= mini(3, alvo.qtd): v = maxf(v, (alvo.moedas - alvo.qtd * preco) * 0.8 + vpl * 0.6)
		if q > 0 and v > 0: c.append({"v": v, "a": {"tipo": "comprar", "navio": n.id, "merc": prod, "qtd": q}, "custo": q * preco})
	# influenciar
	if j.influencia[dest] < D.LIMITES.influencia:
		var lid = Mo.lideres(s)[dest]
		var mx := _max_infl(s.jogadores, dest)
		var prog := float(s.ronda) / float(s.rondasTotal)
		var custo_inf: int = D.CUSTOS.influenciar + D.EQUILIBRIO.influenciaProgressiva * j.influencia[dest]
		var v: float = -custo_inf
		if j.influencia[dest] == 0: v += 2 + (4 if j.entrepostos.size() < 2 and cash >= 8 else 0)
		if lid != j.id and j.influencia[dest] + 1 > mx - (0 if lid else 1): v += vpl * (0.3 + 0.7 * prog)
		if j.missao == "diplomata" and j.influencia[dest] == 0: v += 6
		if j.missao == "senhor": v += 3
		if lid == j.id and mx - _max_infl(s.jogadores.filter(func(x): return x.id != j.id), dest) >= 1: v -= 3
		if v > 0: c.append({"v": v, "a": {"tipo": "influenciar", "navio": n.id}, "custo": custo_inf})
	# investir
	if j.entrepostos.size() < D.LIMITES.entrepostos and not (dest in j.entrepostos):
		var v: float = 2 * vpl - D.CUSTOS.entreposto + (8 if j.missao == "senhor" else 0) + (3 if fim >= 3 else 0)
		c.append({"v": v, "a": {"tipo": "investir", "navio": n.id}, "custo": D.CUSTOS.entreposto, "requerInfluencia": dest if j.influencia[dest] < 1 and not (dest in j.licencas) else null})
	# explorar
	for d in D.DESCOBERTAS:
		var def: Dictionary = D.DESCOBERTAS[d]
		if def.porto != dest or s.descobertas[d].exploradaPor != null: continue
		var r: Dictionary = def.requisito
		if r.get("pista") and j.pistas < r.pista: continue
		if r.get("mercadoria") and not (int(n.carga.get(r.mercadoria, 0)) > 0): continue
		var rec: Dictionary = def.recompensa
		var v: float = vpl * 1.2 - r.get("moedas", 0) + rec.get("moedas", 0) + rec.get("prestigio", 0) * vpl + (vpl if rec.get("artefacto") else 0.0) + (2 if rec.get("carta") else 0) + (2 if rec.get("pista") else 0)
		if j.missao == "cartografo": v += 8
		c.append({"v": v, "a": {"tipo": "explorar", "navio": n.id, "local": d}, "custo": r.get("moedas", 0)})
	# reparar
	if n.casco < n.cascoMax: c.append({"v": (n.cascoMax - n.casco) * 2.5 + (5 if n.casco == 1 else 0), "a": {"tipo": "reparar", "navio": n.id}, "custo": 1 if dest == "BF" else D.CUSTOS.reparar})
	# recrutar
	if Mo.navios_de(s, j.id).size() < D.LIMITES.navios and fim >= 3 and cash >= 16: c.append({"v": 10.0, "a": {"tipo": "recrutar", "navio": n.id, "melhoria": "navio"}, "custo": D.CUSTOS.recrutar.navio.custo})
	if bot.agressivo > 0.5 and n.artilharia < 2 and cash >= 8: c.append({"v": 6.0, "a": {"tipo": "recrutar", "navio": n.id, "melhoria": "artilharia"}, "custo": 4})
	if bot.agressivo > 0.5 and n.tripulacao < 2 and cash >= 7: c.append({"v": 4.0, "a": {"tipo": "recrutar", "navio": n.id, "melhoria": "tripulacao"}, "custo": 3})
	if livre == 0 and n.capacidade < 4 and cash >= 10 and fim >= 3: c.append({"v": 4.0, "a": {"tipo": "recrutar", "navio": n.id, "melhoria": "porao"}, "custo": 4})
	# atacar (palpite: o alvo fica no porto onde está)
	if n.casco >= 2:
		for alvo in s.navios:
			if alvo.dono == j.id or alvo.incapacitado or alvo.porto != dest: continue
			if Mo._tem_pacto(s, j.id, alvo.dono): continue
			var valor_carga := 0
			for m in alvo.carga: valor_carga += alvo.carga[m] * D.MERCADORIAS[m].procura
			var v: float = (valor_carga * 0.25 + (0 if alvo.dono in j.stats.vitorias else (9 if j.missao == "corsario" else 2))) * bot.agressivo * 1.6
			if not j.stats.primeiraVitoria: v += vpl * 0.4 * bot.agressivo
			if v > 1.5: c.append({"v": v, "a": {"tipo": "atacar", "navio": n.id, "alvoNavio": alvo.id}})
	# fundo de maneio: enquanto houver partida pela frente, não gastar o dinheiro que serve para comerciar
	if fim >= 2:
		for x in c:
			var cu: int = int(x.get("custo", 0))
			if cu != 0 and x.a.tipo != "comprar" and x.a.tipo != "investir" and cash - cu < BOT_RESERVA: x.v -= BOT_MULTA
	return c

static func _por_valor(a, b) -> float:
	return b.v - a.v

static func _valor_destino(s: Dictionary, j: Dictionary, n: Dictionary, dest: String, bot: Dictionary) -> float:
	var cands := Mo.ordenar(candidatos(s, j, n, dest, bot, j.dinheiro), _por_valor)
	var v: float = (cands[0].v if cands.size() > 0 else 0.0) + (cands[1].v if cands.size() > 1 else 0.0) * 0.5
	for m in n.carga:
		if not (m in D.PORTOS[dest].procura): v += n.carga[m] * _melhor_destino(s, dest, m, 1) * 0.25
	# contratos: aproximar-se do porto de entrega com a carga certa, ou do porto que a produz
	var d_aqui := Mo.distancias(n.porto)
	var d_la := Mo.distancias(dest)
	var vpl := _valor_pl(s)
	var restam: int = s.rondasTotal - s.ronda
	for id in s.contratosVisiveis:
		var k = Mo.contrato_def(id)
		var premio: float = k.moedas + k.prestigio * vpl + (vpl if j.stats.contratos < 4 else 0.0)
		if int(n.carga.get(k.mercadoria, 0)) >= k.qtd:
			if d_la[k.porto] < d_aqui[k.porto] and d_la[k.porto] <= restam: v += premio * 0.55
		elif n.capacidade >= k.qtd and j.dinheiro >= k.qtd * D.MERCADORIAS[k.mercadoria].origem:
			var fonte = null
			for p in D.PORTOS:
				if D.PORTOS[p].produz == k.mercadoria and (fonte == null or d_aqui[p] < d_aqui[fonte]): fonte = p
			if fonte != null and d_la[fonte] < d_aqui[fonte] and d_la[fonte] + Mo.distancias(fonte)[k.porto] + 1 <= restam: v += premio * 0.25
	if j.missao == "rotas" and dest != n.porto and Mo.soma_carga(n.carga) > 0 and not (Mo.rota_id(n.porto, dest) in j.stats.rotasCarga): v += 5
	if dest == n.porto: v -= 1
	var ac = s.acontecimento if s.acontecimento else {}
	if ac.get("tipo") == "tempestade" and ac.get("rota") and dest != n.porto and ac.rota == Mo.rota_id(n.porto, dest): v -= 4
	if ac.get("tipo") == "furacao" and ac.get("porto") == dest and dest != n.porto: v -= 4
	return v + _rand(bot) * 1.5

static func _chave(a: Dictionary) -> String:
	return str(a.tipo) + str(a.get("navio", "")) + str(a.get("merc", "")) + str(a.get("local", "")) + str(a.get("contrato", ""))

static func decidir_ordens(s: Dictionary, id: String) -> Dictionary:
	var j = Mo.jog(s, id)
	var bot := perfil_bot(s, id)
	var meus := Mo.navios_de(s, id).filter(func(n): return not n.incapacitado)
	var movimentos := {}
	for n in meus:
		var opcoes: Array = [n.porto]
		opcoes.append_array(Mo.vizinhos()[n.porto])
		var melhor: String = n.porto
		var mv := -INF
		for d in opcoes:
			var v := _valor_destino(s, j, n, d, bot)
			if v > mv:
				mv = v; melhor = d
		movimentos[n.id] = melhor
	var cash: int = j.dinheiro
	var acoes := []
	var carta_plano = null
	var todos := []
	for n in meus: todos.append_array(candidatos(s, j, n, movimentos[n.id], bot, cash))
	todos = Mo.ordenar(todos, _por_valor)
	var usados := {}
	var influencia_planeada := {}
	for c in todos:
		if acoes.size() >= 2: break
		var chave := _chave(c.a)
		if usados.has(chave): continue
		if c.a.tipo == "atacar" and acoes.any(func(x): return x.tipo == "atacar"): continue
		if c.get("carta") and carta_plano: continue
		var ganho_antes := 0
		for x in acoes: ganho_antes += x.get("_ganho", 0)
		if c.get("custo", 0) > cash + (ganho_antes if c.a.tipo == "comprar" or c.a.tipo == "investir" else 0): continue
		if c.get("requerInfluencia"):
			if not influencia_planeada.has(c.requerInfluencia): continue
		if c.a.tipo == "influenciar": influencia_planeada[movimentos[c.a.navio]] = true
		usados[chave] = true
		var a: Dictionary = c.a.duplicate(); a._ganho = c.get("ganho", 0)
		acoes.append(a)
		cash -= c.get("custo", 0)
		if c.get("carta"): carta_plano = c.carta
		if c.a.tipo == "influenciar" and acoes.size() < 2:
			var n = Mo.navio(s, c.a.navio)
			var inv = null
			for x in candidatos(s, j, n, movimentos[n.id], bot, cash):
				if x.a.tipo == "investir":
					inv = x; break
			var prox_v := 0.0
			for x in todos:
				if not usados.has(_chave(x.a)):
					prox_v = x.v; break
			if inv and inv.custo <= cash and inv.v > prox_v:
				acoes.append(inv.a.duplicate()); cash -= inv.custo; usados["investir" + n.id] = true
	var peso := {"contrato": 0, "vender": 1, "influenciar": 2, "comprar": 3, "investir": 4}
	acoes = Mo.ordenar(acoes, func(a, b): return peso.get(a.tipo, 5) - peso.get(b.tipo, 5))
	for a in acoes: a.erase("_ganho")
	if acoes.size() < 2 and j.dinheiro >= 3 and _rand(bot) < 0.3:
		var outros := Mo.ordenar(s.jogadores.filter(func(x): return x.id != id), func(a, b): return b.prestigio - a.prestigio)
		if outros.size(): acoes.append({"tipo": "espiar", "alvo": outros[0].id})
	return {"ordens": {"movimentos": movimentos, "acoes": acoes, "armazem": []}, "cartaPlano": carta_plano}

static func escolher_carta(s: Dictionary, id: String, ordens: Dictionary, carta_plano) -> Variant:
	var j = Mo.jog(s, id)
	if j.cartaUsada or j.cartas.is_empty(): return null
	if carta_plano and carta_plano in j.cartas: return {"carta": carta_plano}
	var meus := Mo.navios_de(s, id)
	for n in meus:
		if n.casco < n.cascoMax and not n.incapacitado:
			if "reparacao" in j.cartas: return {"carta": "reparacao", "alvo": n.id}
			break
	var ac = s.acontecimento if s.acontecimento else {}
	if "vento" in j.cartas and (ac.get("tipo") == "tempestade" or ac.get("tipo") == "furacao"):
		for x in meus:
			var d = ordens.movimentos.get(x.id)
			if d and d != x.porto: return {"carta": "vento", "alvo": x.id}
	if "contacto" in j.cartas and ordens.acoes.any(func(a): return a.tipo == "influenciar"): return {"carta": "contacto"}
	if "bandeira" in j.cartas and ordens.acoes.any(func(a): return a.tipo == "atacar"): return {"carta": "bandeira"}
	if "cartanautica" in j.cartas: return {"carta": "cartanautica"}
	if "informador" in j.cartas:
		var outros := Mo.ordenar(s.jogadores.filter(func(x): return x.id != id), func(a, b): return b.prestigio - a.prestigio)
		if outros.size(): return {"carta": "informador", "alvo": outros[0].id}
	return null

static func jogar_planeamento_bot(s: Dictionary, id: String) -> Dictionary:
	var r := decidir_ordens(s, id)
	var ordens: Dictionary = r.ordens
	var c = escolher_carta(s, id, ordens, r.cartaPlano)
	if c: Mo.jogar_carta(s, id, c.carta, c.get("alvo"))
	if not Mo.jog(s, id).efeitos.get("contrabandista"):
		ordens.acoes = ordens.acoes.filter(func(a): return not a.get("clandestina"))
	return ordens

static func manobra_bot(s: Dictionary, id: String, combate: Dictionary) -> String:
	var bot := perfil_bot(s, id)
	var atac: bool = combate.atacante == id
	var meu = Mo.navio(s, combate.navioA if atac else combate.navioD)
	var outro = Mo.navio(s, combate.navioD if atac else combate.navioA)
	var r := _rand(bot)
	if atac:
		if meu.tripulacao > outro.tripulacao and r < 0.45: return "abordar"
		return "bombardear" if r < 0.65 else ("abordar" if r < 0.85 else "manobrar")
	var carregado := Mo.soma_carga(meu.carga) > 0
	if meu.casco <= 1: return "retirar" if r < 0.6 else "manobrar"
	if carregado: return "manobrar" if r < 0.4 else ("retirar" if r < 0.7 else "bombardear")
	return "bombardear" if r < 0.4 else ("manobrar" if r < 0.75 else "retirar")

# Responde às propostas pendentes dirigidas a este bot.
static func responder_pendentes(s: Dictionary, id: String) -> void:
	var j = Mo.jog(s, id)
	var bot := perfil_bot(s, id)
	var pend: Array = s.acordos.filter(func(a): return a.para == id and a.estado == "pendente")
	for a in pend:
		var dar: int = a.dar.moedas
		for m in a.dar.carga: dar += a.dar.carga[m] * 3
		var rec: int = a.receber.moedas
		for m in a.receber.carga: rec += a.receber.carga[m] * 3
		var aceitar: bool = dar >= rec and (bot.agressivo < 0.5 if a.pacto else true) and j.acordosRonda < 1
		if Mo.responder_acordo(s, id, a.id, aceitar) != "": Mo.responder_acordo(s, id, a.id, false)

static func negociar_bot(s: Dictionary, id: String) -> void:
	responder_pendentes(s, id)
	var j = Mo.jog(s, id)
	var bot := perfil_bot(s, id)
	if j.missao == "diplomata" and j.stats.acordos == 0 and j.acordosRonda == 0 and not s.acordos.any(func(a): return a.de == id and a.ronda == s.ronda):
		var bots_outros: Array = s.jogadores.filter(func(x): return x.id != id and x.bot)
		var idx := int(floor(_rand(bot) * maxi(1, s.jogadores.size() - 1)))
		var alvo = bots_outros[idx] if idx < bots_outros.size() else null
		if alvo == null:
			for x in s.jogadores:
				if x.id != id:
					alvo = x; break
		if alvo: Mo.propor_acordo(s, id, {"para": alvo.id, "pacto": true, "dar": {"moedas": 1}, "texto": "Paz nesta ronda?"})
