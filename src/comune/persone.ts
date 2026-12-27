import { useClassifica } from './serata'

export type Persona = { id: string; nome: string }

/** Tutti gli iscritti in ordine alfabetico, e il nome dato l'id. */
export function usePersone(): { persone: Persona[]; nome: (id: string | null | undefined) => string } {
  const persone = (useClassifica() ?? []).map((r) => ({ id: r.profilo_id, nome: r.nome })).sort((a, b) => a.nome.localeCompare(b.nome))
  return { persone, nome: (id) => persone.find((p) => p.id === id)?.nome ?? '...' }
}
