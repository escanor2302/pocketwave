import { decodeText, readMoves } from './Gen1Data.js'
import { InventoryEditor, itemKind } from './InventoryEditor.js'

// Item strings and machine contents are only read from the user's cartridge.
const itemNames = 0x45b8
const machineMoves = 0x1233c

function displayName(name) {
  return name.toLowerCase()
    .replace(/^pierre(?=plante|foudre)/, 'pierre ')
    .replace(/(^|[ -])[a-zé]/g, part => part.toUpperCase())
    .replace(/^P[pv] /, part => part.toUpperCase())
}

export function itemCatalog(rom) {
  const catalog = new Map()
  let cursor = itemNames
  for (let id = 1; id <= 0x53; id++) {
    const end = rom.indexOf(0x50, cursor)
    if (end <= cursor || end - cursor > 16) throw new Error('Noms des objets illisibles.')
    if (itemKind(id)) catalog.set(id, displayName(decodeText(rom.subarray(cursor, end))))
    cursor = end + 1
  }
  const moves = readMoves(rom)
  // The cartridge stores TMs before HMs, but the item IDs are in reverse order.
  for (let index = 0; index < 55; index++) {
    const move = moves[rom[machineMoves + index] - 1]
    if (!move) throw new Error('Attaque de CT ou CS inconnue.')
    const isHM = index >= 50
    const number = isHM ? index - 49 : index + 1
    const id = (isHM ? 0xc3 : 0xc8) + number
    const code = (isHM ? 'CS' : 'CT') + String(number).padStart(2, '0')
    catalog.set(id, code + ' · ' + displayName(move.name))
  }
  return catalog
}

function element(tag, text = '', className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

function button(text, onClick, className = '') {
  const node = element('button', text, className)
  node.type = 'button'
  node.addEventListener('click', onClick)
  return node
}

function numberField(label, value, isMoney = false) {
  const field = element('input', '', isMoney ? 'inventory-money' : 'inventory-quantity')
  field.type = 'number'
  field.inputMode = 'numeric'
  field.min = isMoney ? '0' : '1'
  field.max = isMoney ? '999999' : '99'
  field.required = true
  field.value = String(value)
  field.setAttribute('aria-label', label)
  return field
}

function itemSelect(catalog) {
  const select = element('select')
  select.setAttribute('aria-label', 'Objet à ajouter')
  const groups = [
    ['Favoris', [0x01, 0x28]],
    ['Pierres évolutives', [0x0a, 0x20, 0x21, 0x22, 0x2f]]
  ]
  const favoriteIds = groups.flatMap(([, ids]) => ids)
  const idsFor = kind => [...catalog.keys()].filter(id => itemKind(id) === kind)
  groups.push(
    ['Objets', idsFor('item').filter(id => !favoriteIds.includes(id))
      .sort((a, b) => catalog.get(a).localeCompare(catalog.get(b), 'fr'))],
    ['Capsules techniques', idsFor('tm')],
    ['Capsules secrètes', idsFor('hm')]
  )
  for (const [label, ids] of groups) {
    const group = element('optgroup')
    group.label = label
    for (const id of ids) group.append(new Option(catalog.get(id), String(id)))
    select.append(group)
  }
  return select
}

export function renderInventory(container, { bytes, rom, commit, notice }) {
  const editor = new InventoryEditor(bytes)
  const catalog = itemCatalog(rom)
  let pocket = 'bag'
  const money = numberField('Argent', editor.money, true)
  const wallet = element('div', '', 'row')
  wallet.append(element('b', 'Argent'), money, button('Max', () => { money.value = money.max }))
  const tabs = element('div', '', 'pair')
  const bagButton = button('', () => changePocket('bag'))
  const pcButton = button('', () => changePocket('pc'))
  tabs.append(bagButton, pcButton)
  const select = itemSelect(catalog)
  const count = numberField('Quantité à ajouter', 1)
  select.addEventListener('change', () => {
    count.disabled = itemKind(Number(select.value)) === 'hm'
    if (count.disabled) count.value = '1'
  })
  const addRow = element('div', '', 'row')
  addRow.append(element('b', 'Quantité'), count, button('Ajouter', () => {
    if (!count.reportValidity() || !checkRows()) return
    try {
      editor.add(pocket, Number(select.value), count.valueAsNumber)
      refresh()
    } catch (error) {
      notice(error.message)
    }
  }))
  const list = element('div')
  const save = button('Enregistrer l’inventaire', async () => {
    if (save.disabled || !money.reportValidity() || !checkRows()) return
    save.disabled = true
    try {
      editor.setMoney(money.valueAsNumber)
      await commit(editor.serialize())
    } catch (error) {
      notice(error.message)
    } finally {
      save.disabled = false
    }
  }, 'primary wide')

  function checkRows() {
    return [...list.querySelectorAll('input')].every(input => input.reportValidity())
  }

  function changePocket(next) {
    if (!checkRows()) return
    pocket = next
    refresh()
  }

  function refresh() {
    bagButton.textContent = 'Sac · ' + editor.list('bag').length + '/20'
    pcButton.textContent = 'PC · ' + editor.list('pc').length + '/50'
    bagButton.setAttribute('aria-pressed', String(pocket === 'bag'))
    pcButton.setAttribute('aria-pressed', String(pocket === 'pc'))
    list.replaceChildren()
    const slots = editor.list(pocket)
    if (!slots.length) list.append(element('p', pocket === 'bag' ? 'Le sac est vide.' : 'Le PC est vide.'))
    slots.forEach(({ id, quantity, locked }, index) => {
      const name = catalog.get(id)
      const row = element('div', '', 'row')
      row.append(element('b', name))
      if (locked) {
        row.append(element('small', 'Protégé'))
      } else {
        const field = numberField('Quantité · ' + name, quantity)
        field.disabled = itemKind(id) === 'hm'
        field.addEventListener('input', () => {
          if (field.validity.valid) editor.setQuantity(pocket, index, field.valueAsNumber)
        })
        const remove = button('Retirer', () => {
          if (!checkRows()) return
          editor.remove(pocket, index)
          refresh()
        }, 'remove')
        remove.setAttribute('aria-label', 'Retirer ' + name)
        row.append(field, remove)
      }
      list.append(row)
    })
  }

  const note = element('p', 'Les objets de quête et les CS déjà obtenues sont protégés. Les modifications du sac et du PC sont enregistrées ensemble.', 'notice')
  container.replaceChildren(wallet, note, tabs, select, addRow, save, list)
  refresh()
}
