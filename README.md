# Neon Coast

An original, browser-based third-person open-world sandbox built with Three.js.
The city, character, cars, and shop interiors are generated from simple 3D
geometry; no game assets are required.

## Run the desktop app

```sh
npm install
npm start
```

To run the browser version instead, install dependencies and serve this folder
over HTTP, for example with `python3 -m http.server 4173`, then open
`http://localhost:4173`. Three.js is installed locally, so the game does not
need a CDN connection.

## Windows installer

On Windows, run:

```sh
npm install
npm run dist:win
```

The installer is written to `release/`. It installs Neon Coast with desktop
and Start menu shortcuts.

## Portable Windows app

To build a Windows executable that runs without an installer:

```sh
npm install
npm run dist:win:portable
```

The portable executable is written to `release/`. Copy it to a Windows PC and
run it directly; it does not create Start menu or desktop shortcuts.

## Controls

- **WASD** or **arrow keys** — walk / drive
- **E** — enter or exit a vehicle/business, or talk to a nearby resident
- **Shift** — sprint
- **F** — vehicle boost
- **G** — fire your sidearm at a resident in front of you; police pursue
- **Q / Ctrl** — raise / lower the helicopter
- **WASD** — fly and steer the helicopter
- **E** while airborne in a helicopter — deploy a parachute for a safe landing
- **B** — start a pop-up business at your current location
- **C / P / M** — call a car / sports car / Formula car
- **U / Y / K / O / H / T** — call a bus / bicycle / tank / boat / helicopter / train
- **F2** or **`** — open the local admin console
- **Camera button** — cycle follow, close, and first-person views
- **Esc** — close a shop or bank panel

Explore the generated coastal district, use the market and outfit shop, repair
your car, and deposit or withdraw cash at Coastline Bank. Drive to the Coast
Sprint start marker and press **E** while in a car to race. Visit Sunrise Diner
to eat and refill hunger. Shop interiors also have a fictional, high-risk
getaway event; escape the patrol before its timer runs out. Walk up to a
resident and press **E** to talk. Use **B** or the on-screen button to place a
small business in an open spot; nearby shoppers visit, and you can collect its
earnings by interacting with the stall. Shoppers line up at your business. The
city also includes 100 generated markets, barbers, factories, hotels, cafes,
restaurants, clothing shops, auto services, hardware shops, and studios.

The neighborhood has strolling residents, joggers, shoppers, chat groups,
bench sitters, a produce vendor, a street musician, a phone user, a
photographer, a street sweeper, and a dog walker. Residents avoid a fast-moving
player car, and Nova follows on foot or rides along in a car. The scene uses
uneven road spacing, offset buildings, rounded geometry, textured ground,
palms, additional tree clusters, cats and dogs, street lamps, benches, and a
sunset sky. The city has a 1,000-person simulated population with a lightweight
instanced crowd, plus detailed nearby residents. Sedans, sports cars, Formula
cars, buses, bicycles, a tank, a helicopter, a boat, and a rail car can be
entered and driven. Helicopters lift with **Q**, descend with **Ctrl**, and fly
and steer with **WASD**. Exiting an airborne helicopter deploys a parachute for
a safe, steerable landing. Helicopters can fly over buildings. The Formula
Grand Prix has a marked runway and starting grid; drive a Formula car to its
start gate and press **E** to stage for the race. Nearby residents can start
street fights, and firing your sidearm sends police after you. During a shop
getaway, police fire visible
non-graphic tracer rounds and can capture you if they catch you or your health
runs out. Capture moves the player to a jail cell; release is automatic after
a short sentence and fine. The admin console is a local single-player
allowlist (not a server or security boundary); commands include `help`,
`cash add`, `heal`, `wanted`, `spawn`, `tp`, `jail`, and `release`.
