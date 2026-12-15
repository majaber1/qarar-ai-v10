# Case 001 — Room 307 — Case Bible

> **SPOILERS.** This document is the authored ground truth. It exists for writers, testers
> and the case validator. It is never served to players and never sent to AI models.

## Premise
A storm has closed the coast road of **Marsa Bay**. At 06:40, housekeeping at the
**Saffron Grand Hotel** finds property developer **Nadim Haddad** (58) dead on the bathroom
floor of **Suite 307**. Patrol writes it up as a slip-and-fall. The coroner disagrees.
The player is the detective assigned at 08:00 the next morning, with a soft 48-hour deadline.

## The truth (immutable)
**Omar Farid** (34), the night duty manager, was born **Omar Youssef Mansour**. In 2011
Haddad Holdings evicted 64 families from Block C of Haddad Towers on 48 hours' notice.
Omar's father, Youssef Mansour, refused to leave, was dragged out, and died of heart failure
in 2012. Omar changed his name in 2013 (mother's surname, Farid). Four months ago — two
weeks after Haddad Holdings signed a standing contract on Suite 307 — he took the night
manager job.

On the night: he signed out MASTER-02 at 20:00, watched the suite from the fire
extinguisher opposite 307 (22:58, seen by Dr. Nasser), checked the linen carts at 23:52
(seen by Sami), disabled the 3F camera at 23:58, told Huda at 00:05 he was handling a
fifth-floor noise complaint, entered 307 at 00:12 with MASTER-02, struck the drowsy Nadim
twice with the marble bookend, dragged him to the bathroom, flooded the floor and staged a
fall. At 00:21 Rami Khoury, woken by the thuds, slid a note under 307's door and glimpsed a
navy blazer disappearing into the service stairs with a bundled towel. Omar hid the
bookend in a linen cart, returned to the desk at 00:30 with wet hair and a fresh shirt,
purged 307's access records at 00:41 and re-enabled the camera at 01:10. He did not
know the lock keeps an onboard memory.

See `src/cases/case001/world.ts` → `timeline` for the minute-by-minute truth.

## Cast

| id | Name (EN / AR) | Role | Public face | Truth / secrets |
|---|---|---|---|---|
| layla | Layla Haddad / ليلى حداد, 41 | suspect — wife, owns an art gallery | Grieving, elegant, brittle | Was **not** home: visited 307 22:15–22:45 (Nadim had discovered her **affair with Karim** and was changing his will). Innocent. |
| karim | Karim Saleh / كريم صالح, 46 | suspect — CFO & partner, Haddad Holdings | Smooth, numbers man, sweats under pressure | **Embezzled 4.2M** via "Saleh Advisory". Went up to 307 23:05–23:20; argued; cufflink torn off. **Affair with Layla.** Innocent of murder. When he admits the visit he mentions Nadim saying "the night manager looks at me like he's seen a ghost". |
| samira | Dr. Samira Nasser / د. سميرة ناصر, 52 | suspect — personal physician, at a medical conference in the hotel (room 412) | Precise, clinical, proud | Delivered zolpidem refill at 22:52, left 22:59. **Sold Nadim a fake "unfit to testify" certificate** for the Haddad Towers civil hearing. Saw the night manager loitering by the extinguisher opposite 307. Innocent. |
| rami | Rami Khoury / رامي خوري, 33 | suspect — investigative journalist, room 305 | Sardonic, idealistic, evasive about his methods | Writing an exposé on Haddad Towers. Lies that he was asleep by 23:00 and slid his note "around ten". Actually in the corridor at 00:21; **saw a navy blazer** carrying a towel bundle into the service stairs. Hid it because being in the corridor at 00:21 makes him look guilty. Has research naming Youssef Mansour and son Omar. Innocent. |
| omar | Omar Farid / عمر فريد, 34 | suspect — night duty manager | Courteous, helpful, controlled, always "at your service" | **The killer.** Lies: never left the desk → then "fifth-floor complaint"; MASTER-02 stayed in the cabinet; never met Haddad; camera failed by itself; access log proves nobody entered. |
| huda | Huda Salim / هدى سالم, 27 | witness — night receptionist | Loyal to Omar (her boss), anxious about her job | Omar left the desk 00:05–00:30, came back with wet hair and a changed shirt, told her not to log it. |
| sami | Sami Barakat / سامي بركات, 22 | witness — room-service waiter | Nervous, eager, afraid of management | Delivered tea at 23:46; Nadim alive and drowsy; **no note on the floor**. Saw Omar by the 3F linen carts at 23:52. |
| mona | Mona Aziz / منى عزيز, 67 | witness — retired headmistress, guest in 309 | Sharp, talkative, insomniac | Woman crying ~22:15; man shouting 23:05–23:20 ("you'll ruin me"), complained 23:15; two heavy thuds ~00:15 then running water. |
| lina | Dr. Lina Mourad / د. لينا مراد | expert — forensic examiner | Dry humour, exact | Explains forensic results only once the player has them; hints that smart locks keep onboard memory. |

## Red herrings
- Sedative bottle and the tea (→ Samira / poisoning): tox is clean, zolpidem therapeutic.
- Cufflink K.S. and the shouting (→ Karim): he left at 23:20; Nadim was alive at 23:46.
- New will (→ Layla): she left at 22:48.
- Fake certificate (→ Samira): motive to hide, not to kill; she left at 22:59.
- Rami's note & lie (→ Rami): he was in the corridor in the window — but saw the killer.

## Investigation paths (all valid)
1. **Systems path:** door lock → lock memory (MASTER-02 at 00:12) → key register (Omar) → security console audit (camera off, records purged by admin-night).
2. **People path:** Huda (trust) → Omar left the desk → complaint log has no 5F complaint; Sami (trust) → Omar at linen carts 23:52.
3. **Physical path:** lone bookend → service bay linen cart → fibres = management blazer → locker warrant → blazer with victim's blood.
4. **Motive path:** Samira's certificate / Rami's research → Haddad Towers → Youssef Mansour & son Omar → HR file (name change) / locker photo.

## Proof groups required for a full-score accusation
murder (autopsy/bathroom/slip) · access (lock memory/key register) · weapon (fibre report/blazer blood) ·
opportunity (Huda/Sami statement) · cover-up (security audit/access export) · motive (HR file/research/locker photo).
