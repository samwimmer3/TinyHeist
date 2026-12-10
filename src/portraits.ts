import { specialist, type CharacterId } from './shared/game';

export function portrait(id: CharacterId): string {
  const color = specialist(id).color;
  const headgear = {
    wisp: '<path d="M22 51C21 18 73 12 75 51L69 69H27Z" fill="#343347"/><path d="M28 46C34 24 65 25 69 46L65 67H31Z" fill="#191f2a"/><path d="m27 48 9-13 12 7 12-7 10 13" fill="none" stroke="#b5a0e8" stroke-width="2"/>',
    circuit: '<path d="M25 42C22 14 74 16 72 46L66 59H31Z" fill="#263e3c"/><path d="M28 40C26 18 69 16 70 40L54 30 39 40Z" fill="#597c6c"/><path d="M22 40v20M75 40v20" stroke="#83d7bf" stroke-width="6"/><path d="M74 58v10H62" fill="none" stroke="#83d7bf" stroke-width="2"/>',
    rook: '<path d="M24 45C19 14 75 15 73 46L67 56H30Z" fill="#4a3931"/><path d="M23 39C20 15 77 17 74 39Z" fill="#9a7656"/><path d="M22 39h53" stroke="#e9b477" stroke-width="3"/><path d="M38 25h20" stroke="#d3a474" stroke-width="3"/>',
    zip: '<path d="M26 44C20 20 73 14 73 44Z" fill="#3c526c"/><path d="m23 35 42-9 13 10-51 8Z" fill="#8cbfef"/><path d="m58 23 10-4 7 8-10 4Z" fill="#d5e5e9"/>',
    pulse: '<path d="M23 45C21 14 76 14 73 45L66 59H30Z" fill="#57364b"/><path d="M25 36C32 19 64 19 72 36" stroke="#e69db9" stroke-width="7"/><path d="m48 23-5 12h10l-6 12" stroke="#f4d0df" stroke-width="3"/>',
    echo: '<path d="M22 49C21 16 75 13 75 49L69 66H27Z" fill="#304333"/><path d="M28 37c9-17 32-17 41 0" stroke="#9ed381" stroke-width="4"/><circle cx="23" cy="51" r="7" stroke="#9ed381" stroke-width="3"/><path d="M17 37c-8 9-8 20 0 29" stroke="#9ed381" stroke-width="2"/>',
  }[id];
  return `<svg viewBox="0 0 96 104" fill="none" aria-hidden="true">
    <path d="M8 104V90c0-20 80-20 80 0v14" fill="${color}" opacity=".16"/>
    <path d="M17 104V90c0-21 62-21 62 0v14" fill="#253238" stroke="${color}" stroke-width="1.5"/>
    <path d="m33 78 15 15 15-15M48 93v11" stroke="${color}" opacity=".65" stroke-width="2"/>
    <path d="M35 64h26v19c-6 10-19 10-26 0Z" fill="#b9947e"/>
    ${headgear}
    <path d="M30 46c1-10 35-10 37 0v16c-2 23-34 23-37 0Z" fill="#d5b29a"/>
    <path d="M28 49c9-6 32-6 41 0l-3 15H31Z" fill="#16232b"/>
    <path d="M35 55h9m8 0h9" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
    <path d="m43 74 5 2 6-2" stroke="#8e6e60" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M21 98h12m30 0h12" stroke="${color}" stroke-width="2" opacity=".6"/>
  </svg>`;
}
