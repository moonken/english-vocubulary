// 沪上夜航。只读取调用方传入的航程，不写入学习记录。
(() => {
  let sequence = 0;
  const progress = (step, total) => Number.isFinite(+step) && Number.isFinite(+total) && +total > 0
    ? Math.max(0, Math.min(1, +step / +total)) : 0;
  const shipX = fraction => `translateX(${86 + 823 * fraction}px)`;

  window.moveShip = function (step = 0, total = 5) {
    const fraction = progress(step, total);
    document.querySelectorAll('svg[data-harbor]').forEach(scene => {
      const completed = scene.dataset.harbor === '1';
      scene.dataset.harbor = fraction;
      scene.querySelector('.hn-voyage').style.transform = shipX(fraction);
      scene.querySelectorAll('[data-buoy]').forEach(buoy => {
        buoy.classList.toggle('hn-lit', +buoy.dataset.buoy <= fraction);
      });
      if (fraction < 1) scene.classList.remove('hn-arrived');
      else if (!completed) scene.classList.add('hn-arrived');
    });
  };

  window.harborArt = function (step = 0, total = 5) {
    const id = 'hn' + (++sequence) + '-';
    const fraction = progress(step, total);
    const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join('');
    // Stable stars, windows and reflections even if the host re-renders the view.
    let seed = 1297;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const int = max => Math.floor(random() * max);
    const grad = (name, colors, horizontal = false) =>
      `<linearGradient id="${id + name}" x2="${horizontal ? 1 : 0}" y2="${horizontal ? 0 : 1}">${colors.map((color,i) =>
        `<stop offset="${i/(colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`;
    const glow = (name, color) => `<radialGradient id="${id + name}">
      <stop stop-color="${color}" stop-opacity=".8"/><stop offset=".43" stop-color="${color}" stop-opacity=".32"/>
      <stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
    const paint = name => `url(#${id + name})`;
    const use = (name,x,y,scale=1) => `<use href="#${id + name}" transform="translate(${x} ${y}) scale(${scale})"/>`;
    const windows = (name, color) => `<pattern id="${id + name}" width="18" height="15" patternUnits="userSpaceOnUse">
      <path d="M0 1h3m3 0h3m3 0h3M0 6h3m9 0h3m-9 5h3m3 0h3" stroke="${color}" stroke-width="1.8" opacity=".8"/>
      <path d="M6 6h3M0 11h3" stroke="#91b2eb" stroke-width="1.8" opacity=".35"/></pattern>`;
    const stars = repeat(88, i => {
      const x=int(1000), y=int(112);
      if (Math.hypot(x-362, y-73)<47) return '';
      return i%8 ? `<circle cx="${x}" cy="${y}" r="${.4 + int(4)*.23}" fill="#fffae3" opacity=".${int(6)+4}"/>` :
        `<g transform="translate(${x} ${y})"><path class="hn-star" style="animation-delay:-${i/17}s" fill="#ffe29e" d="M0-5 1-1 4 0 1 1 0 5-1 1-4 0-1-1Z"/></g>`;
    });
    const skyline = (start,end,base,height,colors,details) => {
      let path='', x=start;
      while (x<end) {
        const w=12+int(25), y=base-int(height), roof=int(7);
        path+=`<path fill="${colors[int(colors.length)]}" d="M${x} 183V${y}h4v-${roof}h${w-8}v${roof}h4V183Z"/>`;
        if (details) path+=`<path fill="${paint(int(3)?'ice':'lit')}" opacity=".58" d="M${x+2} ${y+3}h${w-5}V179H${x+2}Z"/>`;
        x+=w-1;
      }
      return path;
    };
    const bund = (x,y,w) => `<g transform="translate(${x} ${y})">
      <rect width="${w}" height="${182-y}" fill="#543961"/>
      <path d="M-1 0H${w+1}M2 5H${w-2}M0 20H${w}" stroke="#ffba77" stroke-width="2"/>
      ${repeat(Math.floor(w/8),i=>`<path transform="translate(${i*8+2} 0)" d="M0 17v-7q2-4 4 0v7Z M0 34V24h4v10Z M0 48V39h4v9Z" fill="#ffda8b" opacity=".${int(5)+5}"/>`)}
      <path d="M1 4V${182-y}M${w-2} 4V${182-y}" stroke="#cc7f75" stroke-width="3"/></g>`;
    const pearl = (y,r) => `<g transform="translate(571 ${y}) scale(${r/20})">
      <circle r="20" fill="${paint('pearl')}" stroke="#ffc3a9"/>
      <path d="M-18-9Q0-2 18-9M-20 1Q0 9 20 1M-17 10Q0 16 17 10" fill="none" stroke="#562967" stroke-width="3"/>
      <path d="M-18-9Q0-2 18-9M-20 1Q0 9 20 1M-17 10Q0 16 17 10" fill="none" stroke="#ffec9d" stroke-width="2" stroke-dasharray="2 2"/>
      <path d="M-17-5Q-14-16-4-17" fill="none" stroke="#fffbbf" stroke-width="2"/></g>`;
    const waves = (x,spread,level,depth,n,color) => {
      let path='';
      for(let i=0;i<n;i++) {
        const z=random(), w=2+int(5+z*23), dx=Math.round((random()+random()-1)*spread*(.5+z));
        path+=`M${x+dx-Math.round(w/2)} ${level+Math.floor(z*depth)}l${w} -1 -3 ${1+int(3)}Z`;
      }
      return `<path fill="${color}" d="${path}"/>`;
    };
    const fireworks = [[184,42,41,'#ffce7e'],[464,68,56,'#b3ffdf'],[662,42,43,'#ffd697'],[902,58,61,'#ffa9ce']].map(([x,y,r,c],i) =>
      `<g transform="translate(${x} ${y})"><g class="hn-burst" style="animation-delay:${.48+i*.24}s" stroke="${c}" stroke-linecap="round">
        ${repeat(16,j=>`<path transform="rotate(${j*22.5})" stroke-width="2.8" d="M0 ${r*.33}v${r*.3}m0 6v${j%2 ? 2 : 9}"/>`)}</g></g>`).join('');
    const stops = Number.isInteger(+total) && +total>0 && +total<=12 ? +total : 5;
    const buoys = repeat(stops, i => {
      const at=(i+1)/stops;
      return `<g transform="translate(${86+823*at} 202)" data-buoy="${at}" class="${fraction>=at?'hn-lit':''}">
        <path d="M-9 2h18L6 6H-6ZM-4 1l2-8h4l2 8" fill="#174667" stroke="#bceddc" stroke-width="1.5"/>
        <circle cy="-9" r="3.5" fill="#96dcd9"/><g class="hn-beacon"><circle cy="-9" r="24" fill="${paint('lamp')}"/>
        <path fill="#ffed9d" d="M0-19 2-11 8-9 2-7 0 0-2-7-8-9-2-11Z"/><path d="M-6 8H6m-10 4h8" stroke="#ffde7d" stroke-width="2"/></g></g>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false" data-harbor="${fraction}" viewBox="0 0 1000 280" preserveAspectRatio="none" style="display:block;width:100%;height:100%;background:#102341;overflow:hidden">
      <style>
        .hn-voyage { transition: transform 1.15s cubic-bezier(.3,.05,.15,1) }
        .hn-bob { animation: hn-swell 3.5s ease-in-out infinite alternate }
        .hn-smoke { animation: hn-steam 3.6s ease-out infinite }
        .hn-star { animation: hn-pulse 2.8s ease-in-out infinite alternate }
        .hn-ripple { animation: hn-shift 4.2s ease-in-out infinite alternate }
        .hn-beacon,.hn-burst { opacity:0 }
        .hn-beacon { transition:opacity .55s ease .45s }
        .hn-lit .hn-beacon { opacity:1 }
        .hn-arrived .hn-burst { animation: hn-fire 1.45s ease-out both }
        @keyframes hn-swell { from{transform:translateY(-2px) rotate(-1deg)} to{transform:translateY(2px) rotate(1deg)} }
        @keyframes hn-steam { 0%{transform:scale(.4);opacity:0} 18%{opacity:.8} 100%{transform:translate(-51px,-27px) scale(1.55);opacity:0} }
        @keyframes hn-pulse { from{opacity:.3} to{opacity:1} }
        @keyframes hn-shift { from{transform:translateX(-5px)} to{transform:translateX(7px)} }
        @keyframes hn-fire { 0%{opacity:0;transform:scale(.04)} 22%{opacity:1} 100%{transform:translateY(10px) scale(1.15);opacity:0} }
        @media (prefers-reduced-motion:reduce) { svg[data-harbor] * { animation:none!important;transition:none!important } .hn-smoke{opacity:.5} }
      </style>
      <defs>
        ${grad('sky',['#102341','#21366a','#356c96','#f3a384'])}
        ${grad('river',['#3fb2b9','#15678a','#102748'])}
        ${grad('moon',['#fffbc1','#ffdc81','#ffa95c'])}
        ${grad('pearl',['#ffbfa0','#f16a9a','#9a478c','#552b76'],true)}
        ${grad('glass',['#98ede0','#3e96b5','#384878','#18345e'],true)}
        ${grad('spire',['#ffd890','#b67687','#54416b'],true)}
        ${glow('glory','#ffbd80')}${glow('lamp','#ffbb44')}${glow('dusk','#ffce9a')}
        ${windows('lit','#ffcb72')}${windows('ice','#8ee6ea')}
        <path id="${id}cloud" d="M0 0h165q-10-4-38-4-12-11-32-6-19-10-35-1-9 7-32 6Z M14 5h79l-61 2Z"/>
        <g id="${id}tree"><circle r="8" fill="#175869"/><circle cy="3" cx="6" r="6" fill="#16435f"/><path d="M-8 0q1-9 11-8" fill="none" stroke="#54b9a2" stroke-width="2"/></g>
      </defs>
      <path fill="${paint('sky')}" d="M0 0H1000V187H0Z"/>
      <ellipse cx="362" cy="152" rx="311" ry="112" fill="${paint('dusk')}"/>
      ${stars}
      <g class="hn-moon"><circle cx="362" cy="73" r="108" fill="${paint('glory')}"/>
      <g fill="none" stroke="#ffdf91" opacity=".33"><circle cx="362" cy="73" r="51"/><circle cx="362" cy="73" r="58" stroke-dasharray="1 5"/></g>
      <circle cx="362" cy="73" r="41" fill="${paint('moon')}" stroke="#ffefad" stroke-width="2"/></g>
      <g fill="#ffc9aa" opacity=".52">${use('cloud',218,93,.87)}${use('cloud',372,105,.78)}${use('cloud',-44,63,.96)}${use('cloud',837,74,1.35)}</g>
      <g fill="none" stroke="#f9ceaa" stroke-linecap="round" opacity=".62">
        <path d="M14 71h133m-52 5h23m311 3h60m4 0h10M253 101h40m74 10h51m451-28h95"/>
        <path d="M205 18 138 42m427-30-43 14M964 22l-35 12" stroke-width="1.5"/></g>
      <path fill="#25375e" d="M390 76q8-1 11 3 2-7 12-8-9 4-11 12-6-5-12-7m28-11q5-1 8 2 2-5 8-6-5 3-7 9-4-4-9-5m-116 8q6 0 9 4 4-4 10-3-8 2-10 6-3-5-9-7"/>
      ${skyline(0,1000,170,31,['#706384','#806888','#627399'],false)}
      ${skyline(0,283,145,42,['#344775','#48568b','#356186'],true)}
      ${skyline(451,1000,153,73,['#304576','#43558b','#2f6786'],true)}
      <!-- 外滩与外白渡桥 -->
      ${bund(-4,127,48)}${bund(42,142,97)}${bund(138,135,72)}${bund(205,145,80)}
      <path d="M57 140v-6h10v-14h46v14h10v6" fill="#794c69" stroke="#ffcb81" stroke-width="2"/>
      <path d="M68 119Q69 101 85 98V91h10v7q17 5 17 21Z" fill="${paint('glass')}" stroke="#ffdb89" stroke-width="2"/>
      <path d="M90 91V83m-12 36q0-16 10-21m14 21q0-16-10-21m-2 0v21" stroke="#ffdf98" fill="none" stroke-width="1.6"/>
      <path d="M56 141 90 130 124 141Z" fill="#df7f63" stroke="#ffdc8c" stroke-width="2"/>
      ${repeat(8,i=>`<path d="M${62+i*8} 144v30" stroke="#ffd797" stroke-width="3.4"/>`)}
      <path d="M157 146V112h4V89h5V81h17v8h5v23h4v34" fill="${paint('spire')}" stroke="#ffbe78" stroke-width="2"/>
      <path d="M163 80l11-17 12 17Z" fill="#4babaa" stroke="#ffdb87"/><path d="M174 67V52m-16 39h33m-36 21h39m-34 8h29" stroke="#ffd581" stroke-width="2"/>
      <circle cx="174.5" cy="101" r="8.8" fill="#fff2a9" stroke="#4b3a68" stroke-width="2"/>
      <path d="M174.5 94v7l5 2" stroke="#4b3a68" fill="none" stroke-width="2"/>
      <path d="M223 145v-19h6l15-24 14 24h6v19" fill="#236680" stroke="#ffd986" stroke-width="2"/>
      <path d="M228 129h30v14h-30Z" fill="${paint('lit')}"/>
      <g stroke="#2a3a5f" stroke-width="3" fill="none">
        <path d="M275 173h170m-151 0v11m62-11v11m64-11v11"/>
        ${repeat(2,i=>`<path transform="translate(${291+i*65} 0)" d="M0 172l12-15h42l11 15-11-15-10 15-12-15-11 15-9-15"/>`)}
        <path d="M274 175H444" stroke="#ffce77" stroke-width="2"/></g>
      <!-- 陆家嘴 -->
      <path d="M461 181v-61l30-14v75m10 0V91l16-14 14 14v90" fill="${paint('glass')}" stroke="#6fcacf"/>
      <path d="M468 127h17v51h-17Zm39-30h19v80h-19Z" fill="${paint('ice')}"/>
      <path d="M605 181V95h12V86h21v9h8v86" fill="#193860" stroke="#8eb6e8"/>
      <path d="M610 99h31v78h-31Z" fill="${paint('ice')}"/>
      <path d="M561 142V75h20v67" fill="${paint('glass')}"/>
      <path d="M571 13v54" stroke="#f9b1c3" stroke-width="2"/>
      <path d="M571 39v24m-6 13v69m12-69v69m-6-69v69" stroke="#ffafa4" stroke-width="3"/>
      <path d="M538 182l33-51 34 51m-34-42v42" stroke="#264168" stroke-width="10" fill="none"/>
      <path d="M536 182l33-51 34 51m-34-42v42" stroke="#f5a8ba" stroke-width="4" fill="none"/>
      <circle cx="571" cy="14" r="3" fill="#ffd284" class="hn-star"/>
      ${pearl(46,5)}${pearl(73,13)}${pearl(133,21)}
      <path d="M701 182V63m0 0V36" stroke="#ffdf96" stroke-width="2"/>
      ${repeat(11,i=>{
        const half=5+2*i;
        return `<path d="M${701-half} ${55+i*11}h${2*half}l-2 3v10h${4-2*half}v-10Z" fill="${paint('spire')}" stroke="#f6ba89"/>
        <path d="M${703-half} ${59+i*11}h${2*half-4}v6h${4-2*half}Z" fill="${paint('lit')}"/>`;
      })}
      <path d="M729 183 740 46H773L781 183Z M745 51l4 13h14l5-13Z" fill-rule="evenodd" fill="${paint('glass')}" stroke="#99ede6" stroke-width="2"/>
      <path d="M741 69h31l-1 109h-36Z" fill="${paint('ice')}"/>
      <path d="M729 182l43-113-5 111Z" fill="#154070" opacity=".5"/>
      <path d="M788 182Q837 87 811 24Q816 17 837 16Q863 111 853 182Z" fill="${paint('glass')}" stroke="#8cf6ee" stroke-width="2"/>
      <path d="M811 26Q830 25 837 16Q857 85 808 182H790Q835 82 811 26" fill="#61c8cc" opacity=".52"/>
      ${repeat(22,i=>`<path d="M${820-Math.round(Math.pow((i-6)/15,2)*28)} ${38+i*6}q16 2 ${21+Math.round(Math.pow((i-5)/16,2)*33)} -6" stroke="#b4f4f5" opacity=".58" fill="none"/>`)}
      <path d="M836 19q20 81-50 163" stroke="#ddedfe" stroke-width="2" fill="none"/>
      <path d="M879 182V90l26-14 16 13v93m17 0v-70l42-18v88" fill="${paint('glass')}" stroke="#8ddeda"/>
      <path d="M884 95h31v86h-31Zm60 22h34v63h-34Z" fill="${paint('lit')}"/>
      ${skyline(419,539,171,34,['#244466','#153955'],true)}
      ${skyline(608,1000,170,39,['#244466','#153955','#254272'],true)}
      ${repeat(24,i=>use('tree',i<9?i*33:431+(i-9)*40,176,.75+int(8)*.08))}
      <path d="M0 179H299m117 0h584" stroke="#122b49" stroke-width="9"/>
      <path d="M0 179H299m117 0h584" stroke="#ffda76" stroke-width="3" stroke-dasharray="6 4"/>
      <!-- 黄浦江 -->
      <path d="M0 183H1000V280H0Z" fill="${paint('river')}"/>
      <g opacity=".72">${waves(500,970,183,98,350,'#15476c')}${waves(500,1030,183,91,290,'#5ad4cd')}</g>
      <g class="hn-ripple">
        ${waves(362,67,183,96,90,'#ffdf88')}${waves(362,39,183,92,39,'#fff5be')}
        ${waves(575,46,183,70,62,'#ed96bc')}${waves(824,70,183,83,65,'#8aeee1')}
        ${[38,90,177,242,489,697,902,968].map(x=>waves(x,35,183,47,24,'#ffbd75')).join('')}
      </g>
      <path d="M-10 260q81-9 193 4t165 1q-142 20-209 14H0M510 280q66-24 194-16t301-6v22Z" fill="#0a2545" opacity=".68"/>
      ${buoys}
      <g class="hn-voyage" style="transform:${shipX(fraction)}">
        <g transform="translate(0 239)">
          <ellipse cy="11" rx="71" ry="7" fill="#0c3859" opacity=".8"/>
          ${waves(0,47,12,14,18,'#ff9050')}
          <g class="hn-ripple" fill="#bbf9df"><path d="M-34-2q-21 9-42 2l7 6-39-3q25 9 80 7M33 8q18 0 33-9l-4 5 14-2q-12 8-43 9Z"/>
          <path d="M-57 15h-38l21 2h13Zm-39-16-36-2 18 4Z"/></g>
          <g class="hn-bob">
            <g transform="translate(-24 -45)" fill="#fffadf">${repeat(4,i=>`<circle r="6.6" class="hn-smoke" style="animation-delay:-${i*.9+.2}s"/>`)}</g>
            <path d="M14-25V-58" stroke="#f8cb79" stroke-width="2.5"/>
            <path d="M13-57Q3-61-10-55l5 3-5 6q11-6 23-3Z" fill="#ff5c4d" stroke="#ffcb74"/>
            <path d="M-29-22l-4-21h16l2 21" fill="#f3643c" stroke="#172c4b" stroke-width="2"/>
            <path d="M-35-43h19m-16 7h15" stroke="#172c4b" stroke-width="4"/>
            <path d="M-10-18v-17h33l7 17" stroke="#132e4d" stroke-width="2" fill="#ffe4a0"/>
            <path d="M-13-35h39" stroke="#ff8738" stroke-width="5" stroke-linecap="round"/>
            <path d="M-5-30H6v8H-5ZM10-30h11l3 8H10Z" fill="#23516a"/>
            <path d="M-40-5v-17h76l4 16" fill="#fff1bc" stroke="#122e4b" stroke-width="2"/>
            <path d="M-42-22h81" stroke="#ff983d" stroke-width="4" stroke-linecap="round"/>
            ${repeat(6,i=>`<rect x="${-34+i*12}" y="-18" width="8" height="9" rx="2" fill="#24445e"/>`)}
            <path d="M-56-10Q13-3 64-14Q55 5 38 10H-42Z" fill="#ff883b" stroke="#112e4c" stroke-width="2.5" stroke-linejoin="round"/>
            <path d="M-53-8Q11 0 61-12" fill="none" stroke="#ffdf76" stroke-width="4"/>
            <path d="M-44 6H45l-9 5h-76Z" fill="#cf4143"/>
            <circle cx="-23" cy="-5" r="7.5" stroke="#ffffd5" stroke-width="4" fill="#1d4362"/>
            <circle cx="-23" cy="-5" r="7.5" stroke="#ea5940" stroke-width="4" fill="none" stroke-dasharray="5.89 5.89"/>
            <path d="M9 0h.1M21-1h.1M33-2h.1" stroke="#1a3853" stroke-width="5" stroke-linecap="round"/>
            <circle cx="51" cy="-15" r="20" fill="${paint('lamp')}"/><circle cx="51" cy="-15" r="3.5" fill="#fff7ba"/>
          </g>
        </g>
      </g>
      ${fireworks}
    </svg>`;
  };
})();
