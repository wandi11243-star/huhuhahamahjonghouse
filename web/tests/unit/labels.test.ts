import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'

/**
 * Pengganti aturan SonarQube "input tanpa label" (Web:InputWithoutLabelCheck), yang tidak mengenal KitField
 * karena label KitField datang dari komponen lain. Setiap input, select, dan textarea harus berada di dalam
 * <label> atau <KitField>, atau punya aria-label / aria-labelledby sendiri.
 */
const APP = join(process.cwd(), 'app')
const CONTROLS = new Set(['input', 'select', 'textarea'])
const LABELS = new Set(['label', 'KitField'])

interface Node { type: number, tag?: string, props?: { name: string, arg?: { content?: string }, value?: { content?: string } }[], children?: Node[], loc: { start: { line: number } } }

function vueFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? vueFiles(join(dir, e.name)) : e.name.endsWith('.vue') ? [join(dir, e.name)] : []))
}

function attr(n: Node, name: string): string | undefined {
  for (const p of n.props ?? []) {
    if (p.name === name || (p.name === 'bind' && p.arg?.content === name)) {
      return p.value?.content ?? ''
    }
  }
  return undefined
}

function unlabeled(n: Node, inLabel: boolean, out: number[]): void {
  if (n.type !== 1) {
    return
  }
  const tag = n.tag ?? ''
  if (CONTROLS.has(tag) && !inLabel && attr(n, 'type') !== 'hidden' && attr(n, 'aria-label') === undefined && attr(n, 'aria-labelledby') === undefined) {
    out.push(n.loc.start.line)
  }
  for (const c of n.children ?? []) {
    unlabeled(c, inLabel || LABELS.has(tag), out)
  }
}

describe('label kolom isian', () => {
  it('setiap input, select, dan textarea punya label yang terbaca pembaca layar', () => {
    const problems: string[] = []
    for (const file of vueFiles(APP)) {
      const { descriptor } = parse(readFileSync(file, 'utf8'), { filename: file })
      const ast = descriptor.template?.ast as Node | undefined
      if (!ast) {
        continue
      }
      const lines: number[] = []
      for (const c of ast.children ?? []) {
        unlabeled(c, false, lines)
      }
      // Baris AST dihitung dari awal file .vue, sama dengan baris di editor.
      problems.push(...lines.map(l => `${relative(APP, file)}:${l}`))
    }
    expect(problems).toEqual([])
  })
})

describe('pemeriksa label', () => {
  function lines(template: string): number[] {
    const ast = parse(`<template>${template}</template>`).descriptor.template?.ast as Node
    const out: number[] = []
    for (const c of ast.children ?? []) {
      unlabeled(c, false, out)
    }
    return out
  }

  it('menangkap kolom tanpa label dan menerima yang berlabel', () => {
    expect(lines('<div><input v-model="x"></div>')).toHaveLength(1)
    expect(lines('<KitField label="Nama"><input v-model="x"></KitField>')).toEqual([])
    expect(lines('<label>Nama <select /></label>')).toEqual([])
    expect(lines('<input :aria-label="t">')).toEqual([])
    expect(lines('<input type="hidden">')).toEqual([])
  })
})
