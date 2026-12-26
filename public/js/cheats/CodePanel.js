import { readLocalFile } from '../core.js'
import { MAX_IMPORT_BYTES } from './CheatEngine.js'

function element(tag, text = '', className = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function button(text, handle, className = '') {
  const node = element('button', text, className)
  node.type = 'button'
  node.addEventListener('click', handle)
  return node
}

function download(panel, text) {
  const link = element('a')
  link.download = 'pocketwave-triches.json'
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  panel.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}

export function renderCodes(container, engine, commit) {
  const panel = element('div', '', 'code-panel')
  const list = element('div')
  const message = element('p', '', 'notice')
  message.setAttribute('role', 'alert')
  const form = element('form', '', 'code-form')
  const title = element('h3')
  const name = element('input')
  name.type = 'text'
  name.required = true
  name.maxLength = 64
  name.placeholder = 'Nom de la triche'
  const code = element('textarea')
  code.required = true
  code.rows = 3
  code.maxLength = 1024
  code.spellcheck = false
  code.autocapitalize = 'characters'
  code.setAttribute('autocorrect', 'off')
  code.placeholder = 'Une ligne par code'
  const enable = element('input')
  enable.type = 'checkbox'
  const buttons = element('div', '', 'pair')
  const submit = element('button', 'Enregistrer', 'primary')
  submit.type = 'submit'
  buttons.append(button('Annuler', reset), submit)
  for (const [label, input] of [['Nom', name], ['GameShark ou Game Genie', code], ['Activer dès la reprise', enable]]) {
    const field = element('label', label, input === enable ? 'option' : '')
    field.append(input)
    form.append(field)
  }
  form.prepend(title)
  form.append(buttons)
  const add = button('Ajouter un code', () => edit(-1), 'primary wide')
  const file = element('input')
  file.type = 'file'
  file.hidden = true
  const tools = element('div', '', 'pair')
  const save = button('Exporter', () => download(panel, engine.exportCodes()))
  tools.append(button('Importer', () => file.click()), save)
  let editing = -1
  let pending = false

  function reset() {
    editing = -1
    form.hidden = message.hidden = true
    tools.hidden = add.hidden = list.hidden = false
    save.disabled = !engine.codes.length
  }

  function edit(index) {
    editing = index
    const entry = engine.codes[index]
    title.textContent = entry ? 'Modifier le code' : 'Nouveau code'
    name.value = entry?.name ?? ''
    code.value = entry?.code ?? ''
    enable.checked = entry?.enabled ?? true
    add.hidden = list.hidden = tools.hidden = message.hidden = true
    form.hidden = false
    name.focus()
  }

  async function change(prepare) {
    if (pending) return
    pending = true
    message.hidden = true
    const controls = panel.querySelectorAll('button:enabled, input:enabled, textarea:enabled')
    controls.forEach(control => { control.disabled = true })
    try {
      const entries = await prepare()
      if (!panel.isConnected) return
      engine.targets(entries)
      await commit(entries)
      reset()
    } catch (error) {
      message.textContent = error.message
      message.hidden = false
      message.scrollIntoView({ block: 'nearest' })
    } finally {
      pending = false
      controls.forEach(control => { control.disabled = false })
      draw()
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault()
    change(() => {
      const entries = engine.codes.slice()
      entries[editing < 0 ? entries.length : editing] = { name: name.value, code: code.value, enabled: enable.checked }
      return entries
    })
  })

  file.addEventListener('change', () => {
    const selected = file.files[0]
    file.value = ''
    if (!selected) return
    change(async () => {
      if (selected.size > MAX_IMPORT_BYTES) throw new Error('Choisissez une liste JSON de 256 Kio au maximum.')
      const incoming = engine.importCodes(new TextDecoder().decode(await readLocalFile(selected)))
      const entries = engine.codes.slice()
      for (const entry of incoming) {
        if (!entries.some(other => other.name === entry.name && other.code === entry.code)) entries.push(entry)
      }
      if (entries.length === engine.codes.length) throw new Error('Aucun nouveau code dans cette liste.')
      return entries
    })
  })

  function draw() {
    list.replaceChildren()
    save.disabled = !engine.codes.length
    engine.codes.forEach((entry, index) => {
      const row = element('div', '', 'row code-entry')
      const toggle = element('input')
      toggle.type = 'checkbox'
      toggle.checked = entry.enabled
      toggle.setAttribute('aria-label', 'Activer ' + entry.name)
      toggle.addEventListener('change', () => change(() =>
        engine.codes.map((item, i) => i === index ? { ...item, enabled: toggle.checked } : item)
      ))
      const label = element('b', entry.name)
      const lines = entry.code.split('\n')
      label.append(element('small', lines[0] + (lines.length > 1 ? ' (+' + (lines.length - 1) + ')' : '')))
      const remove = button('Supprimer', () => {
        if (window.confirm('Supprimer la triche « ' + entry.name + ' » ?')) {
          change(() => engine.codes.filter((item, i) => i !== index))
        }
      }, 'remove')
      row.append(toggle, label, button('Modifier', () => edit(index)), remove)
      list.append(row)
    })
  }

  reset()
  draw()
  panel.append(add, form, message, list, tools, file,
    element('p', 'GameShark écrit à chaque image dans la mémoire de travail (01, ou 90 à 97 sur GBC). Game Genie modifie la copie du jeu en mémoire avec 6 ou 9 chiffres hexadécimaux. Utilisez des codes adaptés à la version et à la langue du jeu.', 'notice'),
    element('p', 'Les listes JSON Pocketwave s’ajoutent à ce jeu avec leurs nouveaux codes désactivés. Désactiver un code arrête son action. Pour annuler ses effets en jeu, restaurez une copie de secours.', 'notice'))
  container.replaceChildren(panel)
}
