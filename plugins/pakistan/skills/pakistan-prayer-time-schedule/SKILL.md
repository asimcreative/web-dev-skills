---
name: pakistan-prayer-time-schedule
description: Plans bookings, deliveries, meetings, notifications and jobs around prayer times, Jumma and Ramadan hours in Pakistan, and calculates the times correctly. Use when an app shows wrong Asr or Fajr times, when slots must close for prayer breaks, when office or shop hours change in Ramadan, when cron jobs run at the wrong Maghrib time, or when adding a namaz timetable.
license: MIT
---

# Pakistan prayer time schedule

Two different things are often mixed: the calculated start of a prayer, and the time people actually stop work, which is the mosque's congregation (jamaat) time. Decide which one the feature needs before you install a library.

## 1. Settle the settings

| Question | Usual answer in Pakistan | Ask because |
| --- | --- | --- |
| Calculation method | University of Islamic Sciences, Karachi (18 degrees for Fajr and Isha) | Other methods move Fajr and Isha by many minutes |
| Asr | Hanafi for the majority, a later time | The earlier Asr is a visible error for most users |
| Shia timetable | Different method and Maghrib rule | Let the user choose. Do not guess from a name or city |
| Place | City coordinates, or the user's location | Karachi and Lahore can differ by half an hour or more |
| Manual correction | Minutes per prayer | Must match the local mosque or a published timetable |

If the output must equal the printed calendar of a certain mosque, import that calendar. Do not tune angles until it fits.

## 2. Calculate

The `adhan` package for JavaScript has the Karachi method. The Asr setting is separate, and its default is the earlier (`shafi`) time:

```js
import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';

export function prayerTimes({ latitude, longitude }, year, month, day, corrections = {}) {
  const params = CalculationMethod.Karachi();
  params.madhab = Madhab.Hanafi;
  Object.assign(params.adjustments, corrections); // for example { maghrib: 2 }
  return new PrayerTimes(new Coordinates(latitude, longitude), new Date(year, month - 1, day), params);
}

export const clock = (date) => date.toLocaleTimeString('en-GB', {
  timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit',
});
```

**The date trap.** The library reads the calendar day from the date's local parts on that machine. On a UTC server, `new Date()` between midnight and 5 am in Pakistan is still yesterday. Take the Pakistani day first:

```js
export function pakistanToday(now = new Date()) {
  const text = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now);
  return text.split('-').map(Number); // [2026, 2, 19]
}
```

Reference values from `adhan` 4.4.6 with these settings, useful as a regression test, not as a religious authority:

| Place and date | Fajr | Sunrise | Dhuhr | Asr | Maghrib | Isha |
| --- | --- | --- | --- | --- | --- | --- |
| Karachi (24.8607, 67.0011), 19 Feb 2026 | 05:47 | 07:03 | 12:47 | 16:52 | 18:29 | 19:45 |
| Lahore (31.5204, 74.3587), 21 Jun 2026 | 03:19 | 04:58 | 12:05 | 17:01 | 19:11 | 20:50 |

Pakistan is UTC+5 without summer time now. Still use the zone name `Asia/Karachi` and not `+05:00`. Summer time was used in some past years, and old records need it.

## 3. Breaks in a booking calendar

Model a break as a window with its own rule, not as five fixed times:

```text
break = { prayer: "asr", source: "calculated" | "fixed", offset_minutes: 15, length_minutes: 20 }
```

- Fixed jamaat times change through the year. Give staff a screen to edit them, with a start date for each change.
- A slot is free only if the **whole** service fits before the break. Check the end of the slot, not just its start.
- Existing bookings win. When a time moves, list the conflicts for staff. Do not move customers silently.
- Do not block the calendar of staff who do not take that break. Ask per person or per shop.
- Friday is a separate rule: a longer break around Jumma. Schools, banks and offices may keep other Friday hours, so ask for them.

## 4. Ramadan

- The month starts when the Central Ruet-e-Hilal Committee announces it, usually the evening before. Prepare two schedules and switch with a setting that a person turns on. Never switch from a calculated Hijri date alone.
- Office, bank, school and courier hours change, and they are announced each year. Ask for the notification or the company's circular.
- Avoid deliveries, calls and maintenance windows in the hour before Iftar.
- Sehri ends with Fajr. Food delivery needs a cut-off with a safety margin, not the exact minute.
- Show Sehri and Iftar with the city name. One national time is wrong for most users.

If a wrong minute can break someone's fast, do not make your app the authority. Show the source, and round towards caution: Sehri earlier, Iftar later.

## 5. Notifications and jobs

- Do not keep a cron entry per prayer. One job shortly after midnight (Pakistan time) calculates the day and queues messages with exact times.
- Recalculate when the user changes city. Cancel the old queue first, or they get two alerts.
- Make each send unique on user, prayer and date.
- Drop a late message. "Asr time" an hour later is worse than none.
- For marketing messages, avoid the prayer windows and the night. For system maintenance, 3 am is not a quiet hour in Ramadan.

## 6. Test

- Midnight to 5 am Pakistan time on a server set to UTC.
- The longest and shortest day, in Karachi and in Gilgit.
- A one-hour slot that touches a break by five minutes.
- A changed jamaat time with existing bookings. A Friday. The first and last day of Ramadan, and Ramadan starting one day later than planned.
- Compare one week with the timetable of a local mosque, and write down the differences.

## Report

List method, Asr setting, place and corrections, who approved them, the source compared, how Ramadan is switched on, Friday rules, and conflicts found in existing bookings. Ask before moving or cancelling real bookings, and before messages go to users.
