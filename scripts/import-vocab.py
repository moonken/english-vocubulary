#!/usr/bin/env python3
"""Import basic cards from the supplied edition's PDF text layer. Requires pdftotext and eSpeak NG."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import subprocess
import sys
import unicodedata

HAN = r'[㐀-鿿]'
HEADER = re.compile(r'^\s*(?:[A-Z0上]\s*(?=\?|\d))?\??\s*(\d{1,4})\s*[.。]\s*([*★]*)\s*(?=[A-Za-z(])')
BOOK_UNIT = re.compile(r'^(?:[一二三四]、|第[一二三四]单元|[六七八]年级[上下])')
CLASS_REF = re.compile(r'^\s*(?:[A-Z0]\s+)?(?:(?:[GＣC6]\s*)?[678B]\s*[.·]?\s*[上下E]\s*[UuO0][1-6IilL]\s*)+')
POS_ATOM = r'(?:link\.?\s*v|aux\.?\s*v|adj|adv|art|num|n|v|prep|pron|conj|det|interj|abbr|int|aux|modal\s*v|vi|vt|pl|excl|indef\.?\s*pron|phr)'
POS_TEXT = rf'{POS_ATOM}\s*[.:](?:\s*(?:&|/|,|和)\s*{POS_ATOM}\s*[.:])*'
POS = re.compile(rf'^({POS_TEXT})\s*', re.I)
UNIT = re.compile(r'\s*\([Uu][1-6Il]\)\s*$')
EXTRA = re.compile(r'^[0-9]?\s*(?:词形拓展|常用词组|近义|反义|谚语|名师点[拨拔]|句型|知识拓展|原书|用法辨析)')
STANDALONE = re.compile(r'^(?:[A-Z0]\s*)?(?:听音频[,，]?背单词(?:\s+[A-Z])?|微信扫码(?:\s+.*)?|\d{1,3}|[A-Z])$')
# Corrections for PDF OCR that interleaves adjacent columns or drops critical glyphs.
OVERRIDE = {
    'u1-0119': {'meaning':'坏的；有害的，不利的；糟糕的，可惜的；严重的'},
    'u1-0165': {'pos':'n.', 'meaning':'自行车', 'variants':['bike']},
    'u1-0189': {'meaning':'（动词 bear 的过去分词，用于 be born）出生；出世'},
    'u1-0208': {'word':'Britain', 'variants':['U.K.']},
    'u1-0218': {'meaning':'燃烧；着火；使烧焦；烫伤'},
    'u1-0228': {'meaning':'靠近；在……旁边；在……时间；不迟于；被；用；由；乘（车）'},
    'u1-0254': {'meaning':'接住；捉住；赶上（车辆等）；染上（疾病）；弄清楚；领会；理解'},
    'u1-0294': {'pos':'n.', 'meaning':'圆圈；圆形；v. 将……圈起来；盘旋；环行'},
    'u1-0309': {'phonetic':'kləʊz'},
    'u1-0470': {'example':'Inside I saw the head nurse, who said Miss Barkley was on duty.'},
    'u1-0527': {'pos':'pron.', 'meaning':'每人，人人', 'variants':['everyone']},
    'u1-0532': {'meaning':'（笔头、口头或操作）考试；测试；检查'},
    'u1-0565': {'pos':'adj.', 'meaning':'远的；adv. 远'},
    'u1-0614': {'meaning':'飞，飞行；乘飞机旅行；（旗帜等）飘动；放（风筝、飞机模型等）'},
    'u1-0624': {'meaning':'（表示目的、用途等）为了……；（表示方向）向……；（表示时间、距离等）达；计；（表示原因）因为……；（表示对象）对……来说'},
    'u1-0653': {'meaning':'（表示起点）从；自；（表示时间）从……开始；（表示距离）离……；距……；（表示来源）来自'},
    'u1-0702': {'meaning':'生长；发育；种植，栽种；逐渐变得；逐渐成为'},
    'u1-0720': {'word':'hardly'},
    'u1-0744': {'word':'hero'},
    'u1-0753': {'meaning':'拿；抱；握住；举行；进行；保持；容纳；使……保持在某位置'},
    'u1-0770': {'meaning':'主人；节目主持人'},
    'u1-0908': {'meaning':'像，跟……一样；v. 喜欢；喜爱；想要（should/would like）'},
    'u1-0802': {'meaning':'在……（位置）里（内）；在……（时间）；在……（情况、状态）中；以……（方法）；使用……（语言）；穿；戴'},
    'u1-0892': {'example':"He left China six years ago. = He's been away from China for six years.", 'exampleZh':'6 年前他离开了中国。'},
    'u1-0920': {'phonetic':'lɪv'},
    'u1-0955': {'word':'manner', 'variants':['manners']},
    'u1-0964': {'meaning':'（通常作单数用）数学'},
    'u1-0975': {'meaning':'中间的；中等的；n. （传播信息的）媒介；手段'},
    'u1-0993': {'example':'The Evil Queen has a magic mirror.'},
    'u1-1009': {'pos':'det. & pron.', 'meaning':'较多的；更大的；更多的；adv. 再；更；n. 更多的量'},
    'u1-1095': {'word':'operate', 'pos':'v.', 'kind':None},
    'u1-1099': {'pos':'conj.', 'meaning':'或者；还是；否则', 'example':"Take the exam carefully, or you won't get full marks.", 'exampleZh':'考试时要仔细，否则你就得不到满分。'},
    'u1-1139': {'pos':'缩写', 'example':'The students have three PE lessons a week.', 'phonetic':'ˌpiː ˈiː'},
    'u1-1147': {'pos':'n., adj. & adv.', 'meaning':'百分比；百分之……', 'variants':['per cent']},
    'u1-1149': {'example':'The performance of Class A students is much better than that of Class B students.', 'exampleZh':'A 班学生的表演明显优于 B 班学生。'},
    'u1-1194': {'pos':'n.', 'meaning':'警察', 'variants':['policewoman']},
    'u1-1222': {'phonetic':'ˈprezənt; prɪˈzent（动词）'},
    'u1-1238': {'phonetic':'prəˈdjuːs'},
    'u1-1277': {'phonetic':'riːd'},
    'u1-1288': {'phonetic':'ˈrekɔːd'},
    'u1-1293': {'phonetic':'rɪˈfjuːz'},
    'u1-1402': {'pos':'adj., det. & pron.', 'meaning':'几个，数个'},
    'u1-1404': {'meaning':'（同 I 和 we 连用，表示将来）将要；会；（用来征求意见）……好吗？'},
    'u1-1467': {'pos':'pron.', 'meaning':'某人；有人', 'variants':['someone']},
    'u1-1568': {'phonetic':'tɪə(r)'},
    'u1-1625': {'word':'toward', 'variants':['towards']},
    'u1-1626': {'example':'The Oriental Pearl TV Tower has attracted tens of millions of visitors since 1995.'},
    'u1-1671': {'example':"April Fool's Day is an unusual holiday. You can play a trick on anybody around you."},
    'u1-1656': {'meaning':'地下的；n. 地铁；地下铁路系统'},
    'u1-1673': {'example':'What makes you so upset?', 'exampleZh':'是什么让你心烦意乱？'},
    'u1-1674': {'pos':'adv.', 'meaning':'在楼上；到楼上', 'example':"You'll find it upstairs.", 'exampleZh':'你能在楼上找到。'},
    'u1-1675': {'phonetic':'juːz'},
    'u1-1747': {'phonetic':'wɪnd'},
    'u1-1773': {'phonetic':'wuːnd'},
    'u1p-0071': {'word':'both ... and ...'},
    'u1p-0135': {'word':'go over'},
    'u1p-0328': {'word':'too ... to'},
    'u2-0012': {'example':'The apartment rents for $500 a month.'},
    'u2-0064': {'phonetic':'ˈdezət'},
    'u2-0066': {'meaning':'吃饭；就餐（dining room：餐厅；客厅）'},
    'u2-0096': {'word':'goodbye', 'variants':['bye']},
    'u2-0153': {'phonetic':'ˈɒbdʒɪkt'},
    'u2-0254': {'example':'She obtained 40% of the vote.', 'exampleZh':'她获得 40% 的选票。'},
    'u2-0197': {'phonetic':'ˈsepəreɪt'},
    'g6a-0019': {'phonetic':'ˌaɪ siː ˈtiː'},
    'g7b-0010': {'pos':'v.', 'meaning':'投（钓线）；抛（钓钩）'},
    'g8a-0004': {'pos':'词组', 'kind':'phrase'},
    'g8a-0013': {'textbookUnit':'U2'},
    'g8a-0022': {'phonetic':'ˈdiː dʒeɪ', 'example':'The DJ played our favourite song at the party.'},
    'g8a-0046': {'phonetic':'ˌaɪ ˈtiː'},
    'g8b-0045': {'word':'low-lying'},
    'g8b-0053': {'pos':'n.', 'kind':'phrase'},
    'g8b-0054': {'pos':'n.', 'kind':'phrase'},
}


def lines_of(text):
    for page, content in enumerate(text.split('\f'), 1):
        if 8 <= page <= 390:
            for n, raw in enumerate(content.splitlines(), 1):
                yield page, n, raw.translate(str.maketrans(dict(zip('①②③④⑤⑥⑦⑧⑨⑩', '※'*10)))), unicodedata.normalize('NFKC', raw).strip()


def records(text):
    current = None
    section = 'u1'
    grades = dict(zip(['六年级上','六年级下','七年级上','七年级下','八年级上','八年级下'], ['g6a','g6b','g7a','g7b','g8a','g8b']))
    for page, n, raw, line in lines_of(text):
        line = re.sub(r'^[A-Z0]\s{2,}(?=\S)', '', line)
        line = re.sub(r'\s{8,}[A-Z0]\s*$', '', line)
        if line.startswith('二、考纲词组的基本用法'): section = 'u1p'
        elif line == '第二单元': section = 'u2'
        elif line == '第三单元': section = 'u3'
        elif (grade := next((v for k, v in grades.items() if line.startswith(k)), None)): section = grade
        hit = HEADER.match(line)
        if hit:
            if current: yield current
            current = dict(section=section, no=int(hit[1]), stars=len(hit[2]), page=page, head=line[hit.end():], body=[])
        elif current and current['section'] == section and line and not BOOK_UNIT.match(line) and not STANDALONE.match(line):
            if line.startswith('※'): continue
            line = CLASS_REF.sub('', line).strip()
            if line: current['body'].append((page, line))
    if current: yield current


def zhpunc(text):
    text = re.sub(r'\s+(?=' + HAN + r')|(?<=' + HAN + r')\s+', '', text)
    return re.sub(r'[;,!?():]', lambda m: dict(zip(';,!?():','；，！？（）：'))[m[0]], text).replace('......', '……').rstrip(' ※')


def cleanword(word):
    return re.sub(r'\s+', ' ', word.replace('※','').strip()).replace('’', "'")


def split_definition(tail):
    # Remove inflected forms and cross-references before the first gloss / POS.
    tail = tail.strip().lstrip('/').strip()
    while tail.startswith('('):
        close = next((m.end() for m in re.finditer(r'[()]',tail) if tail[:m.end()].count('(')==tail[:m.end()].count(')')), 0)
        if not close: break
        inner = tail[1:close-1]
        if re.search(HAN, inner) and not re.search(r'[A-Za-z]',inner): break
        if search_pos := POS.match(tail[close:].strip()):
            tail = tail[close:].strip(); break
        if inner.startswith(('复','单','美','英','<','=')) and (re.search('[A-Za-z]',inner)):
            tail = tail[close:].strip(); continue
        if re.search(r'\b[A-Za-z]+\s*/', inner):
            tail = tail[close:].strip(); continue
        break
    pos = POS.match(tail)
    if pos: return re.sub(r'\s+', ' ', pos[1].replace(':','.')).strip(), tail[pos.end():]
    return '', tail


def first_gloss_boundary(value):
    quote = re.search(HAN, value)
    if not quote: return len(value)
    opening = value.rfind('(', 0, quote.start())
    if opening >= 0 and ')' not in value[opening:quote.start()]: return opening
    if quote.start() and value[quote.start()-1] in '「《【[': return quote.start()-1
    return quote.start()


def head_of(rec):
    head = rec['head']
    section = rec['section']
    tag = UNIT.search(head)
    if tag: head = head[:tag.start()].strip()
    head = head.replace('※', '')
    # Parenthesized spellings/abbreviation expansions before the definition aren't part of the headword.
    inline = re.sub(r'\((?:=|[<〈《][英美])[^()]*\)', '', head)
    gloss_boundary = first_gloss_boundary(inline)
    pre = inline[:gloss_boundary]
    phonetic_match = None if section == 'u1p' else re.search(r'/\s*([^/㐀-鿿]+?)\s*/', pre)
    if phonetic_match:
        word = pre[:phonetic_match.start()].strip()
        raw_ipa = phonetic_match[1]
        pos, meaning = split_definition(inline[phonetic_match.end():])
    else:
        # Some closing slashes were lost by OCR. Use the known POS marker or the next Chinese glyph.
        slash = pre.find('/') if section != 'u1p' else -1
        match = None if section == 'u1p' else re.search(rf'(?<![A-Za-z]){POS_TEXT}(?=\s|\(?[㐀-鿿]|$)', inline[:gloss_boundary+1], re.I)
        if match is None and section != 'u1p':
            match = re.search(rf'{POS_TEXT}$', pre.rstrip(), re.I)
        boundary = match.start() if match else gloss_boundary
        word = inline[:slash if slash >= 0 else boundary].strip()
        raw_ipa = inline[slash+1:boundary].strip() if slash >= 0 else ''
        pos, meaning = split_definition(inline[boundary:])
        if section == 'u1p': pos, meaning = '词组', inline[boundary:]
    return cleanword(word), raw_ipa, pos, meaning, tag[0].strip(' ()') if tag else ''


def join_en(old, new):
    return old + ('' if old.endswith(('-', '—')) or not old else ' ') + new


def content_lines(rec, raw_ipa, pos, meaning):
    body = list(rec['body'])
    while body and body[0][1].startswith('/') and not meaning:
        _, first = body.pop(0)
        _, more_ipa, more_pos, more_meaning, _ = head_of({**rec, 'head':'word' + first})
        raw_ipa = raw_ipa or more_ipa
        pos, meaning = more_pos or pos, more_meaning
    while body and meaning.count('(') > meaning.count(')') and body[0][1].find(')') >= 0:
        _, first = body.pop(0)
        meaning += first
    glosses = []
    while body:
        _, line = body[0]
        extra_pos, gloss = split_definition(line)
        if not extra_pos or not re.search(HAN, gloss): break
        body.pop(0)
        if meaning: glosses.append(f'{extra_pos} {gloss}')
        else: pos, meaning = extra_pos, gloss
    return body, raw_ipa, pos, meaning, glosses


def sentence_of(lines):
    en, zh = '', ''
    for _, line in lines:
        line = re.sub(r'^\([Uu][1-6]\)\s*', '', line.strip(' ※'))
        if not line: continue
        if EXTRA.match(line): break
        if POS.match(line):
            if en and zh: break
            continue
        if not en and not re.match(r'^[\s\"\'“‘(（\-—]*[A-Za-z0-9]', line): continue
        edge = first_gloss_boundary(line)
        eng, cn = line[:edge].strip(), line[edge:].strip()
        if zh:
            if en.startswith('—') and line.startswith('——') and cn:
                zh += ' ' + line
                continue
            if eng or re.search(r'[。！？!?][”’\"\']?$', zh): break
            zh += cn
            continue
        if eng: en = join_en(en, eng)
        if cn: zh = cn
        if zh and re.search(r'[。！？!?][”’\"\']?$', zh) and not en.startswith('—'): break
    en = re.sub(r'\s+', ' ', en).strip()
    en = re.sub(r'([,;:!?])(?=[A-Za-z])', r'\1 ', en)
    en = re.sub(r'\b(will)(you|take|be|cook|love|have|always|come|keep|need)\b|\b(shall)(tell)\b|\b(all)(the)\b|\b(I)(finish)\b',
                lambda m: ' '.join(group for group in m.groups() if group), en, flags=re.I)
    en = re.sub(r"\bstudents'work\b", "students' work", en)
    en = re.sub(r'\s+([,.!?;:])',r'\1',en)
    if en and en[-1].isalnum(): en += '.'
    return en, zhpunc(zh)


def row_of(rec):
    word, raw, pos, meaning, unit = head_of(rec)
    body, raw, pos, meaning, glosses = content_lines(rec, raw, pos, meaning)
    example, zh = sentence_of(body)
    meaning = zhpunc(meaning.strip())
    for extra in glosses: meaning = meaning.rstrip('；') + '；' + zhpunc(extra)
    if not pos and rec['section'] != 'u1p' and not raw and ' ' in word: pos = '词组'
    chapter = rec['section']
    if chapter == 'u1': chapter = 'unit1-' + (re.search(r'[A-Za-z]',word)[0].lower() if re.search(r'[A-Za-z]',word) else '?')
    fields = dict(id=f'{rec["section"]}-{rec["no"]:04}', no=rec['no'], chapter=chapter, page=rec['page'], word=word, pos=pos, meaning=meaning, example=example, exampleZh=zh)
    if rec['stars']: fields['stars'] = rec['stars']
    if unit: fields['textbookUnit'] = unit.replace('I','1').replace('l','1')
    if rec['section'] == 'u1p' or pos == '词组': fields['kind'] = 'phrase'
    fields.update(OVERRIDE.get(fields['id'], {}))
    if fields.get('kind') == 'phrase':
        fields['word'] = re.sub(r'(?<=[A-Za-z])\(', ' (', fields['word'])
        fields['word'] = re.sub(r'\s*\.{2,}\s*', ' ... ', fields['word']).strip()
    return {key:value for key,value in fields.items() if value is not None}, raw


def extracted(text):
    recs = list(records(text))
    expected = dict(u1=1785, u1p=347, u2=272, u3=128, g6a=39, g6b=60, g7a=66, g7b=81, g8a=85, g8b=77)
    for section, count in expected.items():
        found = [r['no'] for r in recs if r['section'] == section]
        if found != list(range(1,count+1)):
            raise ValueError(f'{section}: {len(found)} vs {count}; missing {sorted(set(range(1,count+1)) - set(found))}; duplicates {[n for n,c in Counter(found).items() if c>1]}')
    return recs


VOWELS = 'aeiouæɑəɒɔʊʌɜɪ'
INITIAL_CLUSTERS = frozenset('bl br dr dw fl fr gl gr kl kr kw pl pr sk sl sm sn sp st sw tr tw θr ʃr spl spr skr str skw dʒ tʃ'.split())


def ipa_notation(value):
    def place_stress(match):
        cluster, marker = match.groups()
        if match.start() == 0 or match.string[match.start()-1] == ' ':
            return marker + cluster
        onset = next((cluster[-n:] for n in range(min(3,len(cluster)),1,-1)
                      if cluster[-n:] in INITIAL_CLUSTERS or cluster[-n:].endswith('j')), cluster[-1:])
        if onset == 'ŋ': return match[0]
        return cluster[:-len(onset)] + marker + onset

    value = ' '.join(value.split()).replace('ɹ','r').replace('ɛ','e').replace('ᵻ','ɪ').replace('ɐ','ə')
    value = re.sub(rf'([bdfghjklmnprstvwzçðŋɡʃʒθʔʍ]+)([ˈˌ])(?=[{VOWELS}])', place_stress, value)
    if ' ' not in value and 'ˌ' not in value and len(re.findall(rf'[{VOWELS}ː]+',value)) == 1:
        value = value.replace('ˈ','')
    return value


def reference_ipa(words, command):
    # One end-of-sentence marker per entry makes eSpeak return one record per line.
    # Synthesis is not used as audio; this supplies a labelled reference IPA where the PDF OCR is broken.
    normalized = [w.strip('.!? ').replace('...', ' ').replace('/', ' or ') for w in words]
    out = subprocess.run([*command, '-q','--ipa','-v','en-gb-x-rp','--stdin'], input='\n'.join(w+'.' for w in normalized)+'\n', capture_output=True, text=True, check=True)
    values = out.stdout.strip().splitlines()
    if len(values) != len(words):
        # Some abbreviations with internal periods produce extra clauses.
        values = [subprocess.run([*command,'-q','--ipa','-v','en-gb-x-rp',w], capture_output=True, text=True, check=True).stdout.strip() for w in normalized]
    # Use the textbook convention /i/ for the final, unstressed vowel in baby, very, etc.
    return [re.sub(r'(?<=[bdfghjklmnprstvwzŋɡʃʒθ])ɪ$', 'i', ipa_notation(value))
            if re.search(r'(?:y|ie|ey)$', word, re.I) else ipa_notation(value)
            for word, value in zip(words, values, strict=True)]


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('source', type=Path)
    p.add_argument('output', type=Path)
    p.add_argument('--espeak', nargs='+', default=['espeak-ng'])
    p.add_argument('--inspect', action='store_true', help='Write a diagnostic JSON that includes source OCR rows')
    a = p.parse_args()
    text = subprocess.run(['pdftotext','-layout',str(a.source),'-'], check=True, capture_output=True, text=True).stdout if a.source.suffix.lower()=='.pdf' else a.source.read_text()
    recs = extracted(text)
    pairs = [(r, *row_of(r)) for r in recs if r['section']!='u1' or r['no']>115]
    if a.inspect:
        a.output.write_text(json.dumps(pairs, ensure_ascii=False, indent=1)+'\n'); return
    words = [w for _,w,_ in pairs]
    for w in words:
        for field in ('word', 'pos', 'meaning', 'example', 'exampleZh'):
            if not w[field]: raise ValueError(f'{w["id"]}: missing {field}')
    needs_ipa = [w for w in words if w.get('kind')!='phrase' and 'phonetic' not in w]
    for w, ipa in zip(needs_ipa, reference_ipa([w['word'] for w in needs_ipa], a.espeak), strict=True):
        if not ipa: raise ValueError(f'{w["id"]}: missing reference IPA')
        w['phonetic'] = ipa
        w['phoneticSource'] = 'reference'
    with a.output.open('w') as out:
        out.write('// 基础词卡：纸书编号、释义和首个双语例句；IPA 为标示的英式参考读音。\n')
        out.write('window.SHANGHAI_VOCAB_EXTENSION = [\n')
        for word in words: out.write('  '+json.dumps(word, ensure_ascii=False,separators=(',',':'))+',\n')
        out.write('];\n')
    print(f'Exported {len(words)} cards.', file=sys.stderr)


if __name__ == '__main__': main()
