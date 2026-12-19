# Testes do motor em Godot. Uso: godot --headless --path godot --script res://testes/testar.gd
extends SceneTree

const Mo = preload("res://regras/motor.gd")
const Sim = preload("res://regras/simular.gd")

var falhas := 0

func verificar(cond: bool, msg: String) -> void:
	if not cond:
		falhas += 1
		if falhas < 30: printerr("FALHOU: ", msg)

func _init() -> void:
	var t0 := Time.get_ticks_msec()
	teste_igual_ao_js()
	teste_invariantes()
	teste_exemplo_manual()
	teste_guardar()
	print("Testes terminados em %d ms: %s" % [Time.get_ticks_msec() - t0, "TUDO OK" if falhas == 0 else "%d falhas" % falhas])
	quit(1 if falhas else 0)

# Mesmas sementes que a versão JS: o resultado tem de ser idêntico, texto a texto.
func teste_igual_ao_js() -> void:
	var ref: Array = JSON.parse_string(FileAccess.get_file_as_string("res://testes/referencia.json"))
	var iguais := 0
	for caso in ref:
		var s: Dictionary = Sim.jogar_partida(int(caso.n), int(caso.seed)).s
		var ok := true
		for i in mini(s.registo.size(), caso.textos.size()):
			if s.registo[i].texto != caso.textos[i]:
				verificar(false, "semente %d, registo %d:\n  GD: %s\n  JS: %s" % [caso.seed, i, s.registo[i].texto, caso.textos[i]])
				ok = false; break
		if ok:
			verificar(s.registo.size() == int(caso.registo), "semente %d: registo %d vs %d" % [caso.seed, s.registo.size(), caso.registo])
			verificar(int(s.rng) == int(caso.rng), "semente %d: rng diferente" % caso.seed)
			for k in caso.resultado.size():
				var a: Dictionary = s.resultado[k]
				var b: Dictionary = caso.resultado[k]
				if a.id != b.id or a.pontos.total != int(b.total) or a.posicao != int(b.posicao):
					verificar(false, "semente %d: classificação difere na linha %d" % [caso.seed, k]); ok = false; break
		if ok: iguais += 1
	print("Igual ao JS: %d/%d partidas" % [iguais, ref.size()])

func teste_invariantes() -> void:
	for i in 100:
		var n := 2 + (i % 11)
		var r := Sim.jogar_partida(n, 500 + i, func(st):
			for j in st.jogadores:
				verificar(j.dinheiro >= 0, "dinheiro negativo"); verificar(j.divida >= 0, "dívida negativa")
			for nv in st.navios:
				verificar(Mo.soma_carga(nv.carga) <= nv.capacidade, "porão acima da capacidade")
				verificar(nv.casco >= 0 and nv.casco <= nv.cascoMax, "casco fora dos limites")
			for p in st.mercado: verificar(st.mercado[p].stock >= 0, "stock negativo"))
		var s: Dictionary = r.s
		verificar(s.fase == "terminado", "partida não terminou")
		for j in s.jogadores:
			var p := Mo.pontuacao(s, j)
			verificar(p.total >= 0 and p.total <= 34, "pontuação fora de 0..34")
	print("Invariantes: 100 partidas com 2 a 12 bots")

func teste_exemplo_manual() -> void:
	var s := Mo.criar_partida([{"id": "a", "nome": "Inês"}, {"id": "b", "nome": "Brás"}], 1)
	var nav: Dictionary = Mo.navios_de(s, "a")[0]
	nav.porto = "SB"
	Mo.iniciar_ronda(s); s.acontecimento = {"tipo": "calmaria"}
	Mo.abrir_negociacao(s); Mo.abrir_planeamento(s)
	Mo.submeter_ordens(s, "a", {"movimentos": {nav.id: "SB"}, "acoes": [{"tipo": "comprar", "navio": nav.id, "merc": "acucar", "qtd": 3}]})
	Mo.submeter_ordens(s, "b", {}); Mo.fechar_planeamento(s); Mo.resolver(s)
	verificar(s.jogadores[0].dinheiro == 6, "compra: dinheiro %d" % s.jogadores[0].dinheiro)
	verificar(nav.carga.get("acucar", 0) == 3, "compra: carga")
	Mo.iniciar_ronda(s); s.acontecimento = {"tipo": "calmaria"}; Mo.abrir_negociacao(s); Mo.abrir_planeamento(s)
	Mo.submeter_ordens(s, "a", {"movimentos": {nav.id: "PR"}, "acoes": [{"tipo": "vender", "navio": nav.id, "merc": "acucar", "qtd": 3}]})
	Mo.submeter_ordens(s, "b", {}); Mo.fechar_planeamento(s); Mo.resolver(s)
	verificar(s.jogadores[0].dinheiro == 18, "venda: dinheiro %d" % s.jogadores[0].dinheiro)
	print("Exemplo do manual: comprar 3 açúcar a 2, vender a 4 = +6")

# Guardar a meio e continuar tem de dar a mesma partida que jogar de seguida.
func teste_guardar() -> void:
	const B = preload("res://regras/bots.gd")
	var finais := []
	for guardar in [false, true]:
		var jogadores := []
		for i in 4: jogadores.append({"id": "b" + str(i), "nome": Sim.NOMES[i], "bot": true})
		var s := Mo.criar_partida(jogadores, 77)
		Mo.iniciar_ronda(s)
		while s.fase != "terminado":
			if guardar: s = Guardar._inteiros(JSON.parse_string(JSON.stringify(s)))
			Mo.abrir_negociacao(s)
			for k in 2:
				for j in s.jogadores: B.negociar_bot(s, j.id)
			Mo.abrir_planeamento(s)
			if guardar: s = Guardar._inteiros(JSON.parse_string(JSON.stringify(s)))
			for j in s.jogadores: Mo.submeter_ordens(s, j.id, B.jogar_planeamento_bot(s, j.id))
			Mo.fechar_planeamento(s)
			if Mo.precisa_combate(s):
				Mo.abrir_combate(s)
				for c in s.combates:
					Mo.escolher_manobra(s, c.atacante, c.id, B.manobra_bot(s, c.atacante, c))
					Mo.escolher_manobra(s, c.defensor, c.id, B.manobra_bot(s, c.defensor, c))
			Mo.resolver(s)
			Mo.fim_ronda(s)
		finais.append(JSON.stringify(s.registo.map(func(e): return e.texto)))
	verificar(finais[0] == finais[1], "guardar e continuar muda a partida")
	print("Guardar e continuar: partida igual")
