# Simulador de partidas só com bots (tradução de sim/simular.js).
class_name Simular
extends RefCounted

const Mo = preload("res://regras/motor.gd")
const B = preload("res://regras/bots.gd")
const NOMES = ["Inês", "Brás", "Mara", "Duarte", "Rita", "Tomé", "Leonor", "Vasco", "Sara", "Gil", "Beatriz", "Nuno"]

static func jogar_partida(n: int, seed: int, ao_registar: Callable = Callable()) -> Dictionary:
	var jogadores := []
	for i in n: jogadores.append({"id": "b" + str(i), "nome": NOMES[i], "bot": true})
	var s := Mo.criar_partida(jogadores, seed)
	Mo.iniciar_ronda(s)
	var combates := 0
	var falhas := {}
	var acoes_feitas := {}
	while s.fase != "terminado":
		Mo.abrir_negociacao(s)
		for k in 2:
			for j in s.jogadores: B.negociar_bot(s, j.id)
		Mo.abrir_planeamento(s)
		for j in s.jogadores:
			var e := Mo.submeter_ordens(s, j.id, B.jogar_planeamento_bot(s, j.id))
			assert(e == "", e)
		Mo.fechar_planeamento(s)
		if Mo.precisa_combate(s):
			Mo.abrir_combate(s)
			for c in s.combates:
				Mo.escolher_manobra(s, c.atacante, c.id, B.manobra_bot(s, c.atacante, c))
				Mo.escolher_manobra(s, c.defensor, c.id, B.manobra_bot(s, c.defensor, c))
			combates += s.combates.size()
		Mo.resolver(s)
		for j in s.jogadores:
			for a in s.ordens[j.id].acoes:
				acoes_feitas[a.tipo] = acoes_feitas.get(a.tipo, 0) + 1
				if not a.get("ok"): falhas[a.tipo] = falhas.get(a.tipo, 0) + 1
		if ao_registar.is_valid(): ao_registar.call(s)
		Mo.fim_ronda(s)
	return {"s": s, "combates": combates, "falhas": falhas, "acoesFeitas": acoes_feitas}
