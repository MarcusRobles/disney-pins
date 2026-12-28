# Our Disney pins

A site to organize and search our pin collection. Add boards, pins and fields from the home page.

- `pins.json` holds the boards, the pins and the fields. Collection and Year are the starting fields.
- `tags` in `pins.json` holds the list of names for each tag field, such as Franchise or movie. Pins store the tag's id, so renaming a tag changes it on every pin.
- `choices` in `pins.json` holds the options for each "Pick one" field, such as Edition.
- A "Web link" field, such as Pin & Pop, shows as a link that opens in a new tab.
- `photos/` holds each pin's photo, and `photos/small/` holds the smaller copy used in lists.
- `assets/github.js` saves changes. Every save is a commit, so earlier versions stay in the history.

To add pins, a device needs a fine-grained GitHub key limited to this repo with Contents set to read and write. The site asks for it the first time. Never put the key in this repo.

This repo is public. The site shrinks photos and removes their location before saving. Do not upload original phone photos here directly.

When you change a file in `assets/`, raise its `?v=` number in `index.html`.
