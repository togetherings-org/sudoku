# Accessibility

What Lumenoku does so that everyone can play it, and what it doesn't do yet. If something stops you from playing, please
[open an issue](../../issues/new/choose) and say what you use (a keyboard, a screen reader, a phone ...): we'd like to fix it.

## From Edugame Kit

- **Light, dark, and automatic themes**, **text size** (Normal, Larger, and Largest), and **the player's language**, in Options.
- **How to play** (?, or the `?` key), with the rules and the keys, **About**, and **Options**: each has a name for screen readers,
  and keeps the keyboard inside while it's open (Escape closes it).

## What Lumenoku does

- **Keyboard:** the whole game. The board is one Tab stop: the arrows move between cells, 1 to 9 write a number, N turns corner notes on or
  off, C center notes, A fills in the center notes, Backspace erases, U undoes, and H gives a hint. F turns number first on or off: then 1 to 9
  choose the number, and Enter writes it. Number keys work without Shift on a French keyboard too.
- **Screen readers:** each cell says its row, its column, and what's in it ("Row 3, column 5: 7, given"), and whether it clashes. Hints,
  clashes, how many cells are left, and the result are read out.
- **Color is never alone:** the button that's on has a thick line under it. The puzzle's own numbers are bold, and the player's aren't. Clashing numbers are underlined. A hint's cells
  have a thick outline, and numbers it rules out are crossed out.
- **Contrast:** text on the board reaches 4.5:1 in both themes.
- **Text size:** the buttons and messages follow it. The board fills the room there is.
- **Motion:** the lights on the reef brighten and dim slowly, the animals and the jellyfish drift a little, and a short wave crosses a solved board. None of
  it happens when the device asks for less motion.
- **Time:** there's no time limit. A puzzle can be left and carried on.
- **Sizes:** everything fits without scrolling on phones from 360 by 560 pixels, upright or on their side, and on computers
  (`tests/screens.py` checks it).

## Known gaps

- On a phone held on its side, the notes are very small.
- With the largest text on a small screen, the page may scroll.

## Not checked yet

- A real screen reader (NVDA, JAWS, VoiceOver, or TalkBack): what's above is only checked in the browser test.
- A real phone, Safari, and Firefox.

Edugame Kit's [docs/ACCESSIBILITY.md](https://github.com/togetherings-org/edugame-kit/blob/main/docs/ACCESSIBILITY.md) explains each of
these and how to check them.
