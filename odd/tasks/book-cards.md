Objective: loose notes about the characters, places and ideas of a book, kept on cards that join in a map.
Branch: feat/fichas · Test runner: `pnpm test`, plus `pnpm typecheck` and `pnpm lint`.

## Specs

- S1 — A note belongs to a card or to none. Every book has Personajes, Lugares and Ideas; the reader adds kinds of their own (Colores in Amanecer rojo), each with a shape and, if wanted, a colour per card.
- S2 — A kind made in one book is offered in the rest of its series. A kind is made on its own, in the cards page, never while writing a note; it can be removed while it has no cards. The default ones can be renamed and reshaped, for the whole series, but not removed.
- S3 — `@Nombre` in a note mentions another card of the book. Mentions are read from the text, not stored: renaming a card rewrites them.
- S4 — The map is laid out by `card-map.ts` (no positions stored): kinds around the book, cards around their kind, dashed curves for mentions, with a pill that says so. It grows until nothing overlaps, and the way to turn it that fills the screen best wins.
- S6 — The page of a card shows its notes as one text, a paragraph each, changed in place and saved with a button; leaving with changes asks first. It lists what the card is joined to, and where the book first speaks of it (`first`: a page or a chapter).
- S5 — Cards live in the book record (`cards`), so they travel in backups and the library search finds them. Older backups do not erase them.

## Left out

- Creating a card from an unknown `@Nombre`; carrying cards over to the next book of a series.
