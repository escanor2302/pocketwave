import { library } from './storage.js'

// Each topic targets a real control. A separate modal keeps all demonstrations
// read-only, including file pickers, controller gestures and save operations.
function steps() {
  const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches
  const canImport = !document.querySelector('.splash').hidden && document.querySelector('#import-main use')?.getAttribute('href') === '#upload'
  return [
    {
      id: 'welcome', title: 'Bienvenue sur Pocketwave',
      topics: [
        ['Découvrir', '.brand', 'Jouez à vos jeux Game Boy et Game Boy Color, même sans Internet. Touchez les rubriques du guide pour repérer les commandes sans modifier votre partie.'],
        ['Hors ligne', '#offline', 'En portrait, attendez que le voyant du haut devienne vert avant de couper Internet. Vos jeux et sauvegardes restent sur cet appareil.']
      ]
    },
    !installed && {
      id: 'install', title: 'Installer sur iPhone',
      topics: [
        ['Installation', '#open-settings', 'Dans Safari, touchez Partager, puis « Sur l’écran d’accueil » et « Ajouter ». Ouvrez ensuite Pocketwave depuis son icône avant d’importer vos jeux.']
      ]
    },
    {
      id: 'import', title: 'Importer un jeu',
      topics: [
        canImport
          ? ['Importer', '#import-main', 'Touchez « Importer une ROM ». Dans Fichiers, sélectionnez votre fichier .gb ou .gbc. Décompressez d’abord les archives ZIP.']
          : ['Importer', '#open-library', 'Dans Bibliothèque, touchez « Importer une ROM ». Choisissez votre fichier .gb ou .gbc dans Fichiers, après décompression du ZIP si nécessaire.'],
        ['Bibliothèque', '#open-library', 'Retrouvez ici les jeux importés sur cet appareil. Touchez le nom d’un jeu pour le lancer ou reprendre votre partie.']
      ]
    },
    {
      id: 'controls', title: 'Commandes tactiles',
      topics: [
        ['Croix', '.cross', 'Glissez sur la croix pour changer de direction. Vous pouvez maintenir une direction et appuyer sur un bouton en même temps.'],
        ['A et B', '.actions', 'Selon le jeu, A sert à agir ou à valider et B à revenir en arrière. Essayez aussi une manette Bluetooth compatible.'],
        ['Start et Select', '.system-buttons', 'Start ouvre souvent le menu du jeu. Select permet de changer de sélection ou d’utiliser un raccourci selon le jeu.']
      ]
    },
    {
      id: 'saves', title: 'Sauvegarder et reprendre',
      topics: [
        ['Dans le jeu', '#open-saves', 'Utilisez le menu de sauvegarde du jeu. Si la cartouche le permet, votre progression est enregistrée dans un fichier .sav exportable.'],
        ['États rapides', '#open-saves', 'Touchez « Sauver » dans un des trois emplacements. « Charger » rétablit cet instant précis. Un état automatique facilite aussi la reprise.'],
        ['Fichiers .sav', '#open-saves', '« Exporter .sav » crée une copie externe. « Importer .sav » restaure une copie compatible. Les états rapides restent sur cet appareil.']
      ]
    },
    {
      id: 'options', title: 'Options d’émulation',
      topics: [
        ['Vitesse', '#rate', 'Chaque appui passe à la vitesse suivante, de ×1 à ×2 puis ×4. Revenez à ×1 pour retrouver le son.'],
        ['Volume', '#open-volume', 'Réglez le volume du jeu ou coupez le son sans modifier le volume de votre iPhone.'],
        ['Pause', '#toggle', 'Mettez la partie en pause et touchez « Reprendre » quand vous souhaitez continuer.'],
        ['Affichage', '#open-settings', 'Dans Réglages, choisissez la couleur de la console et activez si besoin le compteur d’images par seconde.'],
        ['Plein écran', '#fullscreen', 'Masquez les éléments de navigation pour agrandir la console. Vous pouvez aussi tourner votre iPhone.']
      ]
    },
    {
      id: 'graphics', title: 'Graphismes HD',
      topics: [
        ['Rendu', '#open-settings', 'Avec un jeu ouvert, choisissez Réglages puis Graphismes. Passez de Normal à HD et comparez la scène en pause. Le réglage est mémorisé pour ce jeu.'],
        ['Packs', '#open-settings', 'Sous Packs graphiques, importez un fichier .pwhd dans Fichiers et cochez-le. Le mode HD personnalisé utilise en priorité le premier pack actif de la liste.'],
        ['Fluidité', '#open-settings', 'Essayez ×2 ou l’économie de batterie si le jeu ralentit. Revenez au mode Normal à tout moment pour retrouver les graphismes du jeu.']
      ]
    },
    {
      id: 'codes', title: 'Gestionnaire de triches',
      topics: [
        ['Codes', '#open-cheats', 'Ouvrez Triches pendant le jeu. Nommez votre code GameShark ou Game Genie et saisissez une ligne par code. Vérifiez la langue et la version du jeu.'],
        ['Activation', '#open-cheats', 'Cochez chaque triche séparément ou touchez « Tout désactiver ». Désactiver un code ne répare pas les changements déjà sauvegardés.']
      ]
    },
    {
      id: 'pokemon', title: 'Pokémon Jaune en français',
      topics: [
        ['Rencontres', '#open-cheats', 'Cherchez un Pokémon par nom ou numéro. Choisissez son niveau et remplacez la prochaine rencontre sauvage ou toutes les suivantes.'],
        ['Pokémon', '#open-cheats', 'Sauvegardez dans le jeu, puis modifiez l’équipe ou les boîtes PC. Le mode normal filtre les attaques. Le mode libre autorise des combinaisons personnalisées.'],
        ['Inventaire', '#open-cheats', 'Modifiez l’argent, le sac ou les objets du PC depuis la sauvegarde du jeu. Les objets de quête sont protégés.'],
        ['Préréglages', '#open-cheats', 'Modifiez l’argent ou désactivez les rencontres aléatoires sans saisir de code. Décochez les effets après usage.'],
        ['Dresseurs', '#open-cheats', 'Sur la carte, restez immobile et désactivez les autres triches. Composez une équipe adverse avec un à six Pokémon pour affronter un dresseur.'],
        ['Entraînement', '#open-cheats', 'Le mode Entraînement propose des adversaires du niveau de votre équipe. Par défaut, il double les gains d’expérience et soigne votre équipe en cas de victoire.']
      ]
    },
    {
      id: 'protection', title: 'Protéger sa progression',
      topics: [
        ['Secours', '#open-cheats', 'Avant une édition, Pocketwave garde une copie de secours. Dans Triches, ouvrez « Secours » puis touchez « Restaurer » pour revenir en arrière.'],
        ['Export régulier', '#open-saves', 'iOS peut supprimer les données locales. Après avoir sauvegardé dans le jeu, exportez régulièrement votre .sav dans Fichiers et conservez plusieurs versions.']
      ]
    }
  ].filter(Boolean)
}

function node(tag, id, text = '') {
  const element = document.createElement(tag)
  element.id = id
  element.textContent = text
  return element
}

function button(id, text, click) {
  const element = node('button', id, text)
  element.type = 'button'
  element.addEventListener('click', click)
  return element
}

// Pick the largest usable region beside the target, keeping navigation visible
// even on a short landscape screen or when text is enlarged.
function position(card, safe, ring, selector) {
  const target = document.querySelector(selector)
  const rect = target?.getClientRects().length ? target.getBoundingClientRect() : document.querySelector('.brand').getBoundingClientRect()
  ring.style.left = rect.left - 4 + 'px'
  ring.style.top = rect.top - 4 + 'px'
  ring.style.width = rect.width + 8 + 'px'
  ring.style.height = rect.height + 8 + 'px'
  const { left, top, right, bottom, width, height } = safe.getBoundingClientRect()
  const gap = 18
  const areas = [
    [left, rect.bottom + gap, width, bottom - rect.bottom - gap],
    [left, top, width, rect.top - top - gap],
    [rect.right + gap, top, right - rect.right - gap, height],
    [left, top, rect.left - left - gap, height]
  ]
  const score = ([, , w, h]) => Math.min(w, 390) * Math.min(h, 375) * (w < Math.min(width, 284) ? 0.1 : 1)
  const [x, y, w, h] = areas.sort((a, b) => score(b) - score(a))[0]
  card.style.width = Math.min(w, 390) + 'px'
  card.style.maxHeight = h + 'px'
  const bounds = card.getBoundingClientRect()
  card.style.left = x + (w - bounds.width) / 2 + 'px'
  card.style.top = y + (h - bounds.height) / 2 + 'px'
}

export async function setupTutorial({ player, panel, notice }) {
  const launcher = document.querySelector('#tutorial-start')
  const mini = button('tutorial-cheats', 'Guide des triches', () => start(true))
  mini.className = 'wide'
  launcher.after(mini)
  const dialog = node('dialog', 'tutorial')
  dialog.setAttribute('aria-labelledby', 'tutorial-title')
  dialog.setAttribute('aria-describedby', 'tutorial-description')
  const safe = node('div', 'tutorial-safe')
  const ring = node('div', 'tutorial-ring')
  const card = node('div', 'tutorial-card')
  const head = node('div', 'tutorial-head')
  const counter = node('span', 'tutorial-step')
  const skip = button('tutorial-skip', 'Passer', () => finish('skipped'))
  const progress = node('div', 'tutorial-progress')
  progress.setAttribute('aria-hidden', 'true')
  head.append(counter, skip)
  const body = node('div', 'tutorial-body')
  const heading = node('h2', 'tutorial-title')
  const topics = node('div', 'tutorial-topics')
  topics.setAttribute('role', 'group')
  topics.setAttribute('aria-label', 'Découvrir les commandes')
  const description = node('p', 'tutorial-description')
  description.setAttribute('aria-live', 'polite')
  body.append(heading, topics, description)
  const actions = node('div', 'tutorial-actions')
  const back = button('tutorial-previous', 'Précédent', () => show(index - 1))
  const next = button('tutorial-next', 'Suivant', () => index === pages.length - 1 ? finish('completed') : show(index + 1))
  next.className = 'primary'
  actions.append(back, next)
  card.append(head, progress, body, actions)
  dialog.append(safe, ring, card)
  document.body.append(dialog)

  let pages, index, selector, key
  let topicText
  const arrange = () => {
    if (!dialog.open) return
    // On compact landscape layouts the central import button leaves no room
    // for the card. Show the same action via the library in the navigation bar.
    const compactImport = selector === '#import-main' && window.innerHeight < 480
    const text = compactImport ? 'Ouvrez Bibliothèque puis « Importer une ROM ». Dans Fichiers, sélectionnez un fichier .gb ou .gbc décompressé.' : topicText
    if (description.textContent !== text) description.textContent = text
    position(card, safe, ring, compactImport ? '#open-library' : selector)
  }
  const observer = new ResizeObserver(arrange)

  function choose(topic) {
    const [, target, text] = pages[index].topics[topic]
    selector = target
    topicText = text
    Array.from(topics.children).forEach((element, item) => {
      element.setAttribute('aria-pressed', String(topic === item))
    })
    arrange()
  }

  function show(page) {
    index = page
    const step = pages[index]
    dialog.dataset.step = step.id
    counter.textContent = 'Étape ' + (index + 1) + ' sur ' + pages.length
    heading.textContent = step.title
    back.disabled = index === 0
    next.textContent = index === pages.length - 1 ? 'Terminer' : 'Suivant'
    progress.replaceChildren(...pages.map((_, i) => document.createElement(i <= index ? 'b' : 'i')))
    topics.replaceChildren(...step.topics.map(([label], i) => button('tutorial-topic-' + i, label, () => choose(i))))
    topics.hidden = step.topics.length < 2
    choose(0)
    body.scrollTop = 0
  }

  async function start(short) {
    if (dialog.open || player.running || !panel.open) return
    await player.pending
    if (!panel.open || launcher.closest('section').hidden || player.running || dialog.open || document.hidden) return
    const cheats = player.cheats
    if (cheats?.trainer?.active || (cheats?.profile && cheats.memory.read(cheats.profile.battle))) {
      notice('Terminez le combat avant de lancer le tutoriel.')
      return
    }
    open(short)
  }

  function open(short) {
    key = short ? 'tutorial.cheats' : 'tutorial'
    pages = steps().filter(step => !short || ['codes', 'pokemon', 'protection'].includes(step.id))
    panel.classList.toggle('tutorial-covered', panel.open)
    dialog.showModal()
    show(0)
    heading.tabIndex = -1
    heading.focus({ preventScroll: true })
    observer.observe(safe)
    observer.observe(card)
    window.addEventListener('resize', arrange)
  }

  function finish(state) {
    observer.disconnect()
    window.removeEventListener('resize', arrange)
    panel.classList.remove('tutorial-covered')
    dialog.close()
    library.set(key, state).catch(() => notice('Le choix du tutoriel n’a pas pu être mémorisé.'))
  }

  dialog.addEventListener('cancel', event => {
    event.preventDefault()
    finish('skipped')
  })
  launcher.addEventListener('click', () => start(false))
  if (await library.setting('tutorial')) return
  const firstVisit = () => {
    if (document.hidden) return
    document.removeEventListener('visibilitychange', firstVisit)
    if (!player.game && !player.running && !panel.open && !dialog.open) open(false)
  }
  document.addEventListener('visibilitychange', firstVisit)
  firstVisit()
}
