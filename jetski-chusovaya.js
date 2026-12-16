'use strict';
/* Конфигуратор брони «Туры на гидроциклах по Чусовой» */
(() => {
  const BOOKING_TRIP = 'jetski-chusovaya';
  const MAP_IMG = 'photos/chusovaya-jetski-routes-map.png';
  const HERO_IMG = 'photos/chusovaya-jetski-hero.jpg';
  const BOOK_FROM = '2027-05-15';
  const BOOK_UNTIL = '2027-10-15';
  const WEEKDAY_DISCOUNT = 0.15;
  const BODY_SIZES = ['M', 'L', 'XL', 'XXL'];
  const HEAD_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];
  const FOOT_SIZES = Array.from({length: 13}, (_, i) => String(35 + i));

  const ROUTES_ACTIVE = {
    half: {
      id: 'half',
      bookable: true,
      name: '«Малый железный караван»',
      kind: 'Полдня',
      km: 48,
      detail: '4–4,5 ч, ≈2 ч на воде. Кольцо до Софронинского (граница парка).',
      priceWeekday: 39000,
      priceWeekend: 45000,
      childExtra: 10000,
      slots: ['10:00', '15:00'],
      slotLabels: { '10:00': 'До обеда', '15:00': 'После обеда' },
      note: 'Два выезда в день — утро или после обеда.'
    },
    lots: {
      id: 'lots',
      bookable: true,
      name: '«Железные караваны Строгановых и Демидовых»',
      kind: 'Световой день',
      km: 72,
      detail: '≈7–8 ч, ≈3 ч на воде. До Курьи, разворот у бойца «Богатырь».',
      priceWeekday: 64500,
      priceWeekend: 75000,
      childExtra: 15000,
      slots: ['10:00'],
      slotLabels: { '10:00': 'Старт 10:00' },
      note: 'Один выезд в день. Обед на базе «Ключ-Камень» после возвращения.'
    }
  };

  const ROUTES_SOON = [
    {id: 'demidov', name: '«Железный караван Демидова»', kind: 'День', km: 168, priceLabel: 'от 95 000 ₽', when: '2028'},
    {id: 'volok', name: '«Демидовский волок»', kind: '2 дня', km: 168, priceLabel: 'от 205 000 ₽', when: '2029'},
    {id: 'mezha', name: '«Межа Строгановых»', kind: '4 дня', km: 306, priceLabel: 'от 305 000 ₽', when: '2029'},
    {id: 'kupec', name: '«Купеческий караван»', kind: 'Корпоратив', km: 72, priceLabel: 'от 92 500 ₽', when: 'по заявке'}
  ];

  const BASE_GEO = {lat: 57.061462, lon: 59.512012};
  const EKB_GEO = {lat: 56.838926, lon: 60.605702};
  const BASE_ADDRESS = 'Свердловская обл., Первоуральский городской округ, д. Каменка, загородный клуб «Ключ-Камень» (правый берег Чусовой)';
  const YANDEX_ROUTE = `https://yandex.ru/map-widget/v1/?ll=${BASE_GEO.lon}%2C${BASE_GEO.lat}&z=11&mode=routes&rtext=${EKB_GEO.lat}%2C${EKB_GEO.lon}~${BASE_GEO.lat}%2C${BASE_GEO.lon}&rtt=auto&pt=${BASE_GEO.lon}%2C${BASE_GEO.lat}%2Cpm2rdm`;
  const YANDEX_LINK = `https://yandex.ru/maps/?rtext=${EKB_GEO.lat},${EKB_GEO.lon}~${BASE_GEO.lat},${BASE_GEO.lon}&rtt=auto&pt=${BASE_GEO.lon},${BASE_GEO.lat},pm2rdm`;

  let draft = null;

  const h = t => (window.uhEscape || (v => String(v ?? '')))(t);
  const rub = n => (window.uhMoney || (x => x + ' ₽'))(n);
  const doRender = () => window.uhRender?.();

  function defaultGear() {
    return { body: 'M', foot: '42', head: 'M' };
  }

  function defaultChildMeta() {
    return { sex: '', age: '', weight: '' };
  }

  function defaultDraft() {
    const units = 2;
    return {
      routeId: 'half',
      units,
      children: Array(units).fill(false),
      childMeta: Array.from({length: units}, defaultChildMeta),
      gear: Array.from({length: units}, defaultGear),
      date: '',
      slot: '10:00'
    };
  }

  function routeOf(d) {
    return ROUTES_ACTIVE[d?.routeId] || ROUTES_ACTIVE.half;
  }

  function isWeekday(iso) {
    if (!iso) return false;
    const w = new Date(iso + 'T12:00:00').getDay();
    return w >= 1 && w <= 5;
  }

  function unitPrice(route, date) {
    const weekend = date && !isWeekday(date);
    return weekend ? route.priceWeekend : route.priceWeekday;
  }

  function quote(d) {
    const route = routeOf(d);
    const units = Math.min(4, Math.max(2, Number(d.units) || 2));
    const price = unitPrice(route, d.date);
    const adult = units * price;
    let child = 0;
    for (let i = 0; i < units; i++) if (d.children?.[i]) child += route.childExtra;
    const subtotal = adult + child;
    const weekday = isWeekday(d.date);
    const discount = weekday ? Math.round(subtotal * WEEKDAY_DISCOUNT) : 0;
    const total = subtotal - discount;
    return { units, price, adult, child, subtotal, discount, total, prepay: Math.round(total * 0.3), weekday };
  }

  function sizeOpts(list, val) {
    return list.map(s => `<option value="${h(s)}" ${String(s) === String(val) ? 'selected' : ''}>${h(s)}</option>`).join('');
  }

  function childMetaBlock(d, i) {
    if (!d.children?.[i]) return '';
    const c = d.childMeta?.[i] || defaultChildMeta();
    return `<div class="jetski-child-meta">
      <label><span class="jetski-size-cap">Пол</span><select name="childSex" data-child-sex="${i}" aria-label="Пол ребёнка">
        <option value="">—</option>
        <option value="m" ${c.sex === 'm' ? 'selected' : ''}>М</option>
        <option value="f" ${c.sex === 'f' ? 'selected' : ''}>Ж</option>
      </select></label>
      <label><span class="jetski-size-cap">Возраст</span><input type="number" min="4" max="17" name="childAge" data-child-age="${i}" value="${h(c.age)}" placeholder="лет" aria-label="Возраст"></label>
      <label><span class="jetski-size-cap">Вес</span><input type="number" min="15" max="90" name="childWeight" data-child-weight="${i}" value="${h(c.weight)}" placeholder="кг" aria-label="Вес"></label>
    </div>`;
  }

  function unitRows(d) {
    const q = quote(d);
    const route = routeOf(d);
    return Array.from({length: q.units}, (_, i) => {
      const g = d.gear[i] || defaultGear();
      return `<fieldset class="jetski-unit" data-unit="${i}"><legend>№${i + 1}</legend>
        <div class="jetski-gear-row">
          <label><span class="jetski-size-cap">Одежда</span><select name="body" data-unit-body="${i}" aria-label="Размер одежды">${sizeOpts(BODY_SIZES, g.body)}</select></label>
          <label><span class="jetski-size-cap">Нога</span><select name="foot" data-unit-foot="${i}" aria-label="Размер ноги">${sizeOpts(FOOT_SIZES, g.foot)}</select></label>
          <label><span class="jetski-size-cap">Голова</span><select name="head" data-unit-head="${i}" aria-label="Размер головы">${sizeOpts(HEAD_SIZES, g.head)}</select></label>
        </div>
        <label class="check jetski-child-check"><input type="checkbox" name="child" data-unit-child="${i}" ${d.children[i] ? 'checked' : ''}> Ребёнок (+${rub(route.childExtra)})</label>
        ${childMetaBlock(d, i)}
      </fieldset>`;
    }).join('');
  }

  function slotBlock(d) {
    const route = routeOf(d);
    if (!d.date) return '<p class="notes">Сначала выберите дату.</p>';
    return route.slots.map(s => `<label class="check jetski-slot"><input type="radio" name="jetskiSlot" value="${h(s)}" ${d.slot === s ? 'checked' : ''}><span><b>${h(route.slotLabels[s] || s)}</b> · старт ${h(s)}</span></label>`).join('');
  }

  function asideHtml(d) {
    const q = quote(d);
    const route = routeOf(d);
    const priceNote = d.date && isWeekday(d.date) ? ' (будни, до скидки 15%)' : d.date ? ' (выходные)' : '';
    const lines = [
      `<div class="jetski-sum-line"><span>${h(route.name)}</span><span>${q.units}× ${rub(q.price)}${priceNote}</span></div>`,
      q.child ? `<div class="jetski-sum-line"><span>Дети-пассажиры</span><span>${rub(q.child)}</span></div>` : '',
      q.discount ? `<div class="jetski-sum-line jetski-sum-disc"><span>Будни −15%</span><span>−${rub(q.discount)}</span></div>` : '',
      `<div class="jetski-sum-total" data-jetski-total>${rub(q.total)}</div>`,
      `<p class="jetski-prepay">Предоплата при подтверждении брони: <b>${rub(q.prepay)}</b> (30%)</p>`
    ].filter(Boolean).join('');
    return `<aside class="jetski-aside" data-jetski-aside><div class="jetski-aside-card"><h2 class="jetski-aside-title">Ваш тур</h2><div class="jetski-sum">${lines}</div>
      <button class="btn jetski-book-btn" type="submit" form="jetski-booking" ${!d.date ? 'disabled' : ''}>Отправить бронирование</button>
      <p class="notes jetski-legal">Оплату на сайте не принимаем: заявка уходит Кате в Telegram или MAX. После подтверждения она свяжется для предоплаты 30%.</p>
    </div></aside>`;
  }

  function contactBlock(d) {
    return `<section class="jetski-section"><h2>Контакт</h2>
    <div class="jetski-contact-quick">
      <div class="row inline"><label>Фамилия<input name="surname" maxlength="80" autocomplete="family-name" value="${h(d.surname || '')}"></label>
      <label>Имя<input name="givenName" maxlength="80" autocomplete="given-name" value="${h(d.givenName || '')}"></label></div>
      <label>Телефон<input name="phone" inputmode="tel" autocomplete="tel" placeholder="+7 900 000-00-00" value="${h(d.phone || '')}"></label>
      <label class="check"><input type="checkbox" name="pdConsent" value="1"> Согласен на обработку персональных данных</label>
    </div></section>`;
  }

  function routeCards(d) {
    const active = Object.values(ROUTES_ACTIVE).map(r => {
      const checked = d.routeId === r.id;
      return `<label class="jetski-route ${checked ? 'is-picked' : ''}">
        <input type="radio" name="routeId" value="${h(r.id)}" ${checked ? 'checked' : ''}>
        <span class="jetski-route-kind">${h(r.kind)} · ${r.km} км</span>
        <span class="jetski-route-name">${h(r.name)}</span>
        <span class="jetski-route-price">от ${rub(r.priceWeekday)} будни / ${rub(r.priceWeekend)} выходные</span>
        <span class="jetski-route-meta">${h(r.detail)}</span>
      </label>`;
    }).join('');
    const soon = ROUTES_SOON.map(r => `<div class="jetski-route jetski-route-soon" aria-disabled="true">
      <span class="jetski-soon-tag">Запуск скоро · ${h(r.when)}</span>
      <span class="jetski-route-kind">${h(r.kind)} · ${r.km} км</span>
      <span class="jetski-route-name">${h(r.name)}</span>
      <span class="jetski-route-price">${h(r.priceLabel)}</span>
    </div>`).join('');
    return active + soon;
  }

  function storyHtml() {
    return `<section class="jetski-story">
      <p class="jetski-expert">Туры организует <b>Катя</b> — вице-чемпионка мира, чемпионка Европы, четырёхкратная чемпионка России по фристайлу на стоячих гидроциклах.</p>
      <p>Чусовая — река, по которой шли «железные караваны»: плоты с чугуном и железом Демидовых и барки Строгановых. С воды видны те же известняковые скалы, что описывали путешественники XIX века.</p>
      <p>Вы сами ведёте современный гидроцикл, а гид ведёт группу и рассказывает историю: купеческие переклады, лоцманов, завод у Староуткинска, легенды манси у камня Шайтан.</p>
      <p>Маршрут проходит мимо «камней-бойцов» — гигантских известняковых стражей у берега. Их видно только с реки: Каменский камень, Высокий, Гребешки, Богатырь у Курьи.</p>
      <p>Старт и финиш на базе «Ключ-Камень» у Каменки: инструктаж, экипировка, чай и сертификат участника. В 2027 году открыты полдневной и дневной форматы — без предоплаты онлайн, заявка уходит в штаб.</p>
    </section>`;
  }

  function howToHtml() {
    return `<section class="jetski-section jetski-getting"><h2>Как добраться</h2>
      <div class="jetski-getting-panel">
        <div class="jetski-getting-text">
          <p><b>Точка сбора:</b> ${h(BASE_ADDRESS)}. Навигатор ставьте на <b>«Ключ-Камень»</b> или <b>д. Каменка</b> (не путать с другими Каменками области).</p>
          <p>На машине из Екатеринбурга — обычно <b>75–85 км</b>, около 1–1,5 ч (через Первоуральск / направление на Чусовую). По приезде паркуетесь на гостевой стоянке клуба, подходите на ресепшен / точку Ural Hearts: регистрация, инструктаж и подбор экипировки. Гид встречает группу у причала на Чусовой.</p>
          <p>Без машины: электричка <b>Екатеринбург — Коуровка</b>, далее такси ~15 км до д. Каменки; либо автобус до Каменки — расписание уточняйте у штаба за день до выезда. Телефон базы: +7 (904) 542-90-74.</p>
        </div>
        <iframe class="jetski-yandex-map" title="Маршрут на автомобиле до Ключ-Камень, д. Каменка" src="${h(YANDEX_ROUTE)}" allowfullscreen loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
        <p class="jetski-getting-foot"><a class="link" href="${h(YANDEX_LINK)}" target="_blank" rel="noopener">Открыть маршрут «Екатеринбург → Ключ-Камень» в Яндекс.Картах ↗</a></p>
      </div>
    </section>`;
  }

  function renderPage(trip, mainEl) {
    if (!draft) draft = defaultDraft();
    const d = draft;
    const toSrc = window.uhImgSrc || (x => x);
    const hero = toSrc(HERO_IMG) || toSrc(trip.image);
    const gallery = (trip.photos || []).map(p => toSrc(p)).filter(Boolean);

    mainEl.innerHTML = `<article class="jetski-page sheet" data-jetski-booking>
      <button class="link" type="button" data-act="sheet-back">← Все поездки</button>
      <div class="jetski-layout">
        <div class="jetski-main">
          ${hero ? `<div class="sheet-hero jetski-hero"><img class="photo" src="${h(hero)}" alt="Гидроциклы Ural Hearts на Чусовой"></div>` : ''}
          <p class="meta">Сезон 2027 · бронь с 15 мая · ${h(trip.area)}</p>
          <h1>${h(trip.name)}</h1>
          <p class="lead">Экспедиции Ural Hearts «Железные караваны» — собственный продукт клуба на базе «Ключ-Камень».</p>
          ${storyHtml()}

          <section class="jetski-section"><h2>Карта маршрутов</h2>
            <p class="notes">Оранжевый — полдня, жёлтый — дневной маршрут 2027; розовый и синий — запуск в 2028–2029.</p>
            <figure class="jetski-map-wrap"><img class="photo jetski-map-img" src="${h(toSrc(MAP_IMG) || MAP_IMG)}" alt="Карта маршрутов железных караванов на Чусовой"></figure>
          </section>

          <form id="jetski-booking" class="jetski-form" novalidate>
            <section class="jetski-section"><h2>Маршрут</h2><div class="jetski-routes" data-jetski-routes>${routeCards(d)}</div>
              <p class="notes" data-jetski-route-note>${h(routeOf(d).note)}</p></section>

            <section class="jetski-section"><h2>Гидроциклы и экипировка</h2>
              <p class="notes">Сезон 2027: 2–4 гидроцикла на выезд. Укажите размеры — подберём куртку, обувь и гидрокостюм.</p>
              <label>Количество<select name="units" aria-label="Количество гидроциклов">${[2, 3, 4].map(n => `<option value="${n}" ${quote(d).units === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
              <div class="jetski-units" data-jetski-units>${unitRows(d)}</div>
            </section>

            <section class="jetski-section"><h2>Дата и время</h2>
              <label>Дата<select name="date" aria-label="Дата тура">
                <option value="">— выберите —</option>
                ${jetskiDateOptions(d.date)}
              </select></label>
              <div class="jetski-slots" data-jetski-slots><h3 class="jetski-slots-title">Слот</h3>${slotBlock(d)}</div>
            </section>

            ${contactBlock(d)}

            <footer class="jetski-footnote"><p class="notes">При подтверждении брони — предоплата <b>30%</b>. В будни дополнительно −15% к тарифу. Не публичная оферта.</p></footer>
          </form>

          ${gallery.length ? `<h2>Ещё фото</h2><div class="gallery grid jetski-gallery">${gallery.map((p, i) => `<img class="photo jetski-gallery-photo jetski-gallery-photo-${i % 5}" src="${h(p)}" alt="Туры на гидроциклах по Чусовой — фото ${i + 1}" tabindex="0" role="button" aria-haspopup="dialog" data-lightbox-photo>`).join('')}</div>` : ''}

          ${howToHtml()}

          <a class="btn katya-float" href="https://t.me/ekaterina_sukhova_Ural_hearts" target="_blank" rel="noopener noreferrer">Связаться с Катей</a>
        </div>
        ${asideHtml(d)}
      </div>
    </article>`;
  }

  function jetskiDateOptions(selected) {
    const out = [];
    const from = new Date(BOOK_FROM + 'T12:00:00');
    const until = new Date(BOOK_UNTIL + 'T12:00:00');
    const fmt = d => d.toISOString().slice(0, 10);
    const label = d => d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long' });
    for (let d = new Date(from); d <= until; d.setDate(d.getDate() + 1)) {
      const iso = fmt(d);
      out.push(`<option value="${iso}" ${iso === selected ? 'selected' : ''}>${label(d)}</option>`);
    }
    return out.join('');
  }

  function readDraftFromDom(root) {
    const d = {...draft};
    const picked = root.querySelector('input[name="routeId"]:checked');
    if (picked?.value && ROUTES_ACTIVE[picked.value]) d.routeId = picked.value;
    d.units = Number(root.querySelector('[name="units"]')?.value) || 2;
    d.date = root.querySelector('[name="date"]')?.value || '';
    const route = routeOf(d);
    d.slot = root.querySelector('input[name="jetskiSlot"]:checked')?.value || route.slots[0];
    d.surname = root.querySelector('[name="surname"]')?.value?.trim() || '';
    d.givenName = root.querySelector('[name="givenName"]')?.value?.trim() || '';
    d.phone = root.querySelector('[name="phone"]')?.value?.trim() || '';
    const units = Math.min(4, Math.max(2, d.units));
    d.children = Array.from({length: units}, (_, i) => !!root.querySelector(`[data-unit-child="${i}"]`)?.checked);
    d.gear = Array.from({length: units}, (_, i) => ({
      body: root.querySelector(`[data-unit-body="${i}"]`)?.value || 'M',
      foot: root.querySelector(`[data-unit-foot="${i}"]`)?.value || '42',
      head: root.querySelector(`[data-unit-head="${i}"]`)?.value || 'M'
    }));
    d.childMeta = Array.from({length: units}, (_, i) => ({
      sex: root.querySelector(`[data-child-sex="${i}"]`)?.value || '',
      age: root.querySelector(`[data-child-age="${i}"]`)?.value?.trim() || '',
      weight: root.querySelector(`[data-child-weight="${i}"]`)?.value?.trim() || ''
    }));
    return d;
  }

  function patchAside(root) {
    const aside = root.querySelector('[data-jetski-aside]');
    if (!aside) return;
    aside.outerHTML = asideHtml(draft).trim();
  }

  function handleInput() {
    const root = document.querySelector('[data-jetski-booking]');
    if (!root) return;
    const prevUnits = draft?.units;
    const prevRoute = draft?.routeId;
    draft = readDraftFromDom(root);
    const route = routeOf(draft);
    if (!route.slots.includes(draft.slot)) draft.slot = route.slots[0];
    if (draft.units !== prevUnits || draft.routeId !== prevRoute) {
      while ((draft.gear?.length || 0) < draft.units) draft.gear.push(defaultGear());
      while ((draft.children?.length || 0) < draft.units) draft.children.push(false);
      while ((draft.childMeta?.length || 0) < draft.units) draft.childMeta.push(defaultChildMeta());
      renderPage(window.uhFind(BOOKING_TRIP), document.querySelector('#main'));
      return;
    }
    const routesHost = root.querySelector('[data-jetski-routes]');
    if (routesHost) routesHost.innerHTML = routeCards(draft);
    const unitsHost = root.querySelector('[data-jetski-units]');
    if (unitsHost) unitsHost.innerHTML = unitRows(draft);
    const slotsHost = root.querySelector('[data-jetski-slots]');
    if (slotsHost) slotsHost.innerHTML = `<h3 class="jetski-slots-title">Слот</h3>${slotBlock(draft)}`;
    const note = root.querySelector('[data-jetski-route-note]');
    if (note) note.textContent = route.note;
    patchAside(root);
  }

  function handleSubmit(form) {
    const root = document.querySelector('[data-jetski-booking]');
    draft = readDraftFromDom(root || form);
    const route = routeOf(draft);
    if (!ROUTES_ACTIVE[draft.routeId]?.bookable) throw Error('Этот маршрут пока недоступен для брони.');
    if (!draft.date) throw Error('Выберите дату.');
    if (!route.slots.includes(draft.slot)) throw Error('Выберите время выезда.');
    for (let i = 0; i < draft.units; i++) {
      if (draft.children[i]) {
        const c = draft.childMeta[i] || {};
        if (!c.sex || !c.age || !c.weight) throw Error(`Заполните пол, возраст и вес ребёнка у водителя ${i + 1}.`);
      }
    }
    const q = quote(draft);
    if (!draft.surname || !draft.givenName) throw Error('Укажите фамилию и имя.');
    if (!draft.phone) throw Error('Укажите телефон.');
    if (!form.querySelector('[name="pdConsent"]')?.checked) throw Error('Нужно согласие на обработку данных.');
    const dateRu = draft.date.split('-').reverse().join('.');
    const units = Array.from({length: q.units}, (_, i) => {
      const g = draft.gear[i] || defaultGear();
      const c = draft.children[i] ? draft.childMeta[i] || {} : null;
      const kid = c ? `, с ребёнком (${c.sex === 'f' ? 'девочка' : 'мальчик'}, ${c.age} лет, ${c.weight} кг)` : '';
      return `• №${i + 1}: одежда ${g.body}, нога ${g.foot}, голова ${g.head}${kid}`;
    });
    const msg = [
      'Здравствуйте, Катя! Хочу забронировать тур на гидроциклах.',
      '',
      `Маршрут: ${route.name}`,
      `Дата: ${dateRu}, старт ${draft.slot}${route.slotLabels[draft.slot] ? ` (${route.slotLabels[draft.slot]})` : ''}`,
      `Гидроциклов: ${q.units}`,
      ...units,
      `Сумма по сайту: ${rub(q.total)}${q.discount ? ` (с учётом скидки в будни ${rub(q.discount)})` : ''}`,
      `Предоплата 30%: ${rub(q.prepay)}`,
      '',
      `Имя: ${draft.surname} ${draft.givenName}`,
      `Телефон: ${draft.phone}`
    ].join('\n');
    window.uhKatyaSend?.('Бронь гидроциклов', msg, 'Отправьте заявку Кате удобным способом. Она подтвердит дату и пришлёт реквизиты для предоплаты.');
    draft = null;
    doRender?.();
  }

  window.uhJetski = { BOOKING_TRIP, renderPage, handleInput, handleSubmit, resetDraft: () => { draft = null; } };
})();