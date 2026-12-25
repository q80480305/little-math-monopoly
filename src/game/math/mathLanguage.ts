import type { Exercise, MathItem, MathProblem } from './mathQuestionBank'

export const items: Record<MathItem, { name: string; unit: string; remove: string }> = {
  apple: { name: '苹果', unit: '个', remove: '送出' },
  balloon: { name: '气球', unit: '个', remove: '飞走' },
  carrot: { name: '胡萝卜', unit: '根', remove: '送出' },
  star: { name: '星星', unit: '颗', remove: '送出' },
  coin: { name: '金币', unit: '枚', remove: '花掉' },
}

function countFrom(start: number, change: number) {
  return Array.from({ length: Math.abs(change) }, (_, i) => start + Math.sign(change) * (i + 1)).join('、')
}

function operation(change: number) {
  return change > 0 ? `加${change}` : `减${-change}`
}

function symbol(change: number) {
  return change > 0 ? `+ ${change}` : `− ${-change}`
}

type Language = Pick<MathProblem, 'prompt' | 'speech' | 'hint' | 'success' | 'equation'>

export function describe({ kind, visual, answer }: Exercise, item: MathItem): Language {
  const { start, changes, target } = visual
  const [first, second] = changes
  const { name, unit, remove } = items[item]
  const initial = `原来有${start}${unit}${name}`
  const change = (n: number) => n > 0 ? `又得到${n}${unit}` : `${remove}了${-n}${unit}`
  const direction = first > 0 ? '接着' : '往回'
  const together = '我们一起数一数吧！'

  switch (kind) {
    case 'add':
    case 'subtract': {
      const prompt = `${first > 0 ? '一共有' : '还剩'}几${unit}${name}？`
      return {
        prompt,
        speech: `${initial}，${change(first)}，${prompt}`,
        equation: `${start} ${symbol(first)} = ?`,
        hint: `${together}从${start}${direction}数${Math.abs(first)}下，${countFrom(start, first)}。现在有${answer}${unit}。`,
        success: `太棒啦！${start}${operation(first)}等于${answer}！`,
      }
    }
    case 'count':
    case 'recognize': {
      const prompt = kind === 'count' ? `数一数，有几${unit}${name}？` : '找一找，选出对应的数字'
      return {
        prompt,
        speech: kind === 'count' ? prompt : `这里有${start}${unit}${name}。找一找，哪个数字读作${start}？`,
        equation: `? ${unit}${name}`,
        hint: `${together}${countFrom(0, start)}。一共有${answer}${unit}${name}，选数字${answer}。`,
        success: `数对啦！这里有${answer}${unit}${name}！`,
      }
    }
    case 'compare': {
      const other = visual.other!
      const word = visual.askLarger ? '多' : '少'
      const prompt = `较${word}的那组有几${unit}？`
      return {
        prompt,
        speech: `一组有${start}${unit}${name}，另一组有${other}${unit}。${prompt}`,
        equation: `${start} 和 ${other}`,
        hint: `我们把两组排一排，一一配对。${Math.max(start, other)}${unit}那组多出${Math.abs(start - other)}${unit}。较${word}的那组有${answer}${unit}。`,
        success: `答对啦！${answer}比${answer === start ? other : start}${word}！`,
      }
    }
    case 'missingAdd':
    case 'missingSubtract': {
      const action = first > 0 ? '又拿来' : remove
      const prompt = `${action}了几${unit}${name}？`
      return {
        prompt,
        speech: `${initial}，现在有${target}${unit}。${prompt}`,
        equation: `${start} ${first > 0 ? '+' : '−'} ? = ${target}`,
        hint: `${together}从${start}${direction}数到${target}，${countFrom(start, first)}。数了${answer}下，${action}了${answer}${unit}。`,
        success: `找对啦！${start}${operation(first)}等于${target}！`,
      }
    }
    case 'chain': {
      const middle = start + first
      return {
        prompt: `现在有几${unit}${name}？`,
        speech: `${initial}，${change(first)}，然后${change(second)}。现在有几${unit}呢？`,
        equation: `${start} ${symbol(first)} ${symbol(second)} = ?`,
        hint: `我们分两步算吧！${start}${operation(first)}是${middle}，再用${middle}${operation(second)}，就有${answer}${unit}了。`,
        success: `太棒啦！${start}${operation(first)}，再${operation(second)}，等于${answer}！`,
      }
    }
    case 'split':
      return {
        prompt: `另一份有几${unit}？`,
        speech: `把${start}${unit}${name}分成两份，一份有${target}${unit}，另一份有几${unit}？`,
        equation: `${target} + ? = ${start}`,
        hint: `${together}先分出${target}${unit}，再数另一份，${countFrom(0, answer)}。另一份有${answer}${unit}。`,
        success: `分对啦！${target}和${answer}合起来就是${start}！`,
      }
    case 'pattern': {
      const sequence = visual.sequence!
      const step = sequence[1] - sequence[0]
      const prompt = `下一组有几${unit}？`
      return {
        prompt,
        speech: `看看每组${name}的数量，${sequence.join('、')}。${prompt}`,
        equation: `${sequence.join('，')}，?`,
        hint: `一起找规律吧！每组都比前一组${step > 0 ? '多' : '少'}${Math.abs(step)}${unit}。${sequence.at(-1)}${operation(step)}是${answer}。`,
        success: `找到规律啦！${sequence.join('、')}，接下来是${answer}！`,
      }
    }
  }
}
