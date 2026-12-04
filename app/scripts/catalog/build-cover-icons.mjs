/**
 * Picks a picture for every song cover from the words in its title:
 * "London Bridge" gets a bridge, "Twinkle, Twinkle, Little Star" a star,
 * "Der Lindenbaum" a tree. Titles are English, German and French, so each
 * rule lists the word in all three. The first rule that matches wins, so
 * the more specific ones come first.
 *
 * Icons are Material Design Icons (Apache-2.0, pictogrammers.com). Only the
 * ones used here are copied into src/generated/coverIcons.ts.
 *
 *   node scripts/catalog/build-cover-icons.mjs [--report]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mdi from '@mdi/js';

const here = path.dirname(fileURLToPath(import.meta.url));

// [icon, word stems]. A stem of 5+ letters matches the start of a word,
// a shorter one the whole word or its plural. A stem ending in ~ also
// matches the end of a long German compound ("Nussbaum" → baum~).
const RULES = [
  // Specific things first.
  ['bridge', 'bridge brucke pont'],
  ['train', 'train railway eisenbahn'],
  ['email-outline', 'post letter brief lettre message botschaft auftrag'],
  ['earth', 'atlas world welt monde globe brasil brazil espanha spain italien italy welschland ethiopia land~'],
  ['castle', 'castle schloss burg chateau tower turm halls'],
  ['crown', 'king konig roi queen konigin reine crown krone prince prinz throne enthroned kingdom reich majesty'],
  ['ring', 'ring bride braut brautschmuck wedding hochzeit vows noce fiance'],
  ['pine-tree', 'christmas weihnacht noel tannenbaum yule midwinter bleak carol nowell bethlehem deck nicholas'],
  ['star-four-points-outline', 'manger krippe creche magi wise'],
  ['gift-outline', 'gift geschenk cadeau'],
  ['bell-outline', 'frere jacques bell glocke glockchen cloche carillon chime'],
  ['candle', 'candle kerze bougie advent'],
  ['grave-stone', 'tombeau grave grab cimetiere tomb friedhof churchyard death tod mort dead tote ermordung'],
  ['bread-slice-outline', 'bun bread brot pain baker backer feijoada'],
  ['cross', 'cross kreuz croix calvary crucif gethsemane passion'],
  ['bird', 'dove taube colombe spirit geist peace friede angel engel ange anges gabriel'],
  ['church', 'church kirche eglise temple zion jerusalem sanctuary cure pilgrim'],
  ['book-open-variant', 'word wort psalm scripture bible gospel faith glaube foundation'],
  ['sail-boat', 'boat ship schiff bateau sail matelot sailor schiffer barke row fahrt rheinfahrt voyage'],
  ['lighthouse', 'lamp lampe lighthouse leuchtturm phare'],
  ['anchor', 'anchor anker harbour harbor hafen port'],
  ['fish', 'fish fisch poisson fischer pecheur forelle trout'],
  ['island', 'island insel~ insel ile'],
  ['waves', 'sea ocean meer mer wave welle flut flood tide deep tiefe seaboard sereia mermaid nixe siren see~'],
  ['water', 'fontaine fountain quelle~ swim river fluss rhein strom bach brook stream quelle source riviere bachesranft fountain brunnen wasser water eau schilf reed roseau'],
  ['water-outline', 'tear trane thrane thranen larme weep weinen pleur cry'],
  ['weather-pouring', 'rain regen pluie storm sturm gewitter orage'],
  ['snowflake', 'snow schnee neige winter hiver frost ice eis gefror'],
  ['weather-windy', 'wind breeze vent hauch aolsharfe'],
  ['weather-night', 'ruh ruhe rest night nacht~ nacht nuit natt nocturne serenade standchen moon mond lune evening abend soir dusk twilight dammerung dark darkness dunkel sourdine'],
  ['star-four-points-outline', 'star stern~ stern etoile twinkle wish wunsch desir desire hope hoffnung'],
  ['weather-sunset-up', 'morning morn morgen matin dawn aube aubade daybreak sunrise fruh lever'],
  ['white-balance-sunny', 'sun sonne soleil summer sommer ete day tag jour today light licht lumiere bright shine glanz gold'],
  ['cloud-outline', 'reverie cloud wolke nuage sky himmel ciel heaven heav dream traum reve celestial'],
  ['image-filter-hdr', 'rock fels rocher arirang earth mountain berg alp hill hugel montagne valley tal~ tal'],
  ['pine-tree-variant', 'forest wald~ wald bois foret wood holz hunter jager jagd chasse'],
  ['tree', 'tree baum~ baum arbre linden lindenbaum oak eiche chene willow weide grove hain fichte'],
  ['leaf-maple', 'autumn herbst automne leaf blatt feuille fall harvest ernte'],
  ['flower-tulip', 'spring fruhling printemps may mai blossom blute bloom april'],
  ['flower-poppy', 'rose rosen rosin'],
  ['flower', 'blumlein daffodil daffodils flower blume~ blume blumchen fleur lilac lilas violet veilchen lily lilie daisy garden garten jardin heide fuchsia forget vergiss'],
  ['grass', 'meadow wiese aue auen field feld prairie pasture grun green vert countryman'],
  ['fruit-citrus', 'orange oranger lemon zitron citron'],
  ['glass-wine', 'wine wein vin drink trink toast syne'],
  ['bird', 'bird hirondelle hirondelles voglein wings fluge vogel~ vogel oiseau nightingale nachtigall lark lerche skylark alouette swallow schwalbe cuckoo kuckuck sparrow robin raven rabe blackbird amsel wren swan schwan schwanengesang'],
  ['owl', 'owl eule hibou'],
  ['butterfly-outline', 'butterfly schmetterling papillon'],
  ['bee', 'bee biene abeille'],
  ['snake', 'serpent snake schlange'],
  ['horse-variant', 'races racing camptown horse pferd ross cheval rider reiter riding ride doodle'],
  ['sheep', 'sheep schaf lamb lamm agneau shepherd hirt berger flock herde moutons'],
  ['cat', 'cat katze chat kitten marmotte'],
  ['rabbit', 'rabbit hase lapin bunny'],
  ['cow', 'cow kuh vache farmer bauer dell farm vieh cattle'],
  ['baby-face-outline', 'child kind enfant baby cradle wiege berceuse lullaby wiegenlied sleep schlaf sommeil infant wake knabe boy lad'],
  ['human-female', 'lass nanny mother mutter mere maid madchen girl maiden jungfrau fille daughter tochter mary maria marie sister schwester weib wife jane nell mignonne'],
  ['sword', 'soldier soldat battle schlacht war krieg knight ritter warrior sword schwert hauptmann captain messer knife gefangene prisoner'],
  ['flag-outline', 'vaterland homeland fatherland patrie nation anthem march marsch colors yankee'],
  ['home-outline', 'home heim heimkehr heimweh haus house maison hearth heimat nachbar neighbour'],
  ['city-variant-outline', 'city stadt ville gasse street rue town empire'],
  ['window-closed-variant', 'window fenster fenetre voile veil'],
  ['hand-wave', 'farewell abschied adieu abreise trennung parting departure goodbye'],
  ['handshake-outline', 'friend freund ami amie fidelity treue sympathy apology'],
  ['shoe-print', 'wegweiser wander walk road strasse weg path pfad journey reise wanderer fremde ferne far away stranger'],
  ['clock-outline', 'time zeit temps hour stunde heures clock uhr year jahr years memory souvenir recollection erinnerung rappelle gedenk remember'],
  ['infinity', 'eternal ewig ewige forever toujours always'],
  ['eye-outline', 'eye auge augen yeux look blick regarde behold'],
  ['account-voice', 'voice stimme voix parole speak sprich sprichst sagen dirai'],
  ['heart-broken', 'broken wund wounded sorrow schmerz grief trauer leid kummer lament lamento triste tristesse sad weh bitter bitteres elegie elegy lassitude ungeduld'],
  ['heart', 'liebhaber lover love lieb liebe~ liebe lieber liebes liebst liebste liebchen schatz amour aime aimerons heart herz~ herz coeur kiss kuss baiser darling lips tendrement adoration erotylon'],
  ['guitar-acoustic', 'susanna banjo guitar guitare gitarre lute laute mandolin zither zitherknabe'],
  ['violin', 'violin geige fiddle musikant spielmann minstrel boheme bohemien'],
  ['piano', 'entertainer piano klavier elise'],
  ['music-clef-treble', 'symphony sinfonie cantilene music musik musique'],
  ['trumpet', 'trumpet trompete horn hallelujah alleluia gladness praise lob jubilate juchhe rejoice joyful joy freude'],
  ['dance-ballroom', 'tarentelle tarantella dance tanz danse waltz walzer valse cancan minuet menuett polka villanelle'],
  ['trophy-outline', 'triumph victory victoria gloire glory sieg'],
  ['drama-masks', 'clown jester narr fool crazy diva'],
  ['campfire', 'gypsy zigeuner zigeunerin fire feuer feu flame torch fackel gluhend'],
  ['feather', 'song lied~ lied chanson poem gedicht sonett sonnet ballad ballade romance romanze'],
  ['hands-pray', 'invocation thank danke believed pray gebet priez priere lord herr god gott dieu jesus christ christians savior saviour redeemer holy heilig amen grace gnade soul seele ame wonder sin sunde'],
];

// Covers that match nothing take one of these by the song's kind, so a
// list of unmatched songs still alternates instead of repeating one picture.
const FALLBACK = {
  hymn: ['hands-pray', 'church', 'candle', 'cross', 'book-open-variant'],
  song: ['feather', 'music-clef-treble', 'piano', 'violin', 'flower', 'weather-night', 'heart', 'cloud-outline'],
  folk: ['home-outline', 'tree', 'campfire', 'violin'],
  classical: ['music-clef-treble', 'violin', 'piano', 'trumpet'],
};

const camel = (name) => 'mdi' + name.split('-').map((p) => p[0].toUpperCase() + p.slice(1)).join('');
const used = new Set([...RULES.map((r) => r[0]), ...Object.values(FALLBACK).flat()]);
const paths = {};
for (const name of used) {
  const d = mdi[camel(name)];
  if (!d) throw new Error(`no icon named ${name}`);
  paths[name] = d;
}

const lines = [
  '// GENERATED by scripts/catalog/build-cover-icons.mjs. Do not edit.',
  '// Icons: Material Design Icons, Apache-2.0, https://pictogrammers.com',
  '',
  'export const COVER_ICON_PATH: Record<string, string> = ' + JSON.stringify(paths, null, 1) + ';',
  '',
  '/** [icon, word stems] in priority order. */',
  'export const COVER_RULES: [string, string[]][] = ' + JSON.stringify(RULES.map(([i, w]) => [i, w.split(' ')])) + ';',
  '',
  'export const COVER_FALLBACK: Record<string, string[]> = ' + JSON.stringify(FALLBACK) + ';',
  '',
];
fs.writeFileSync(path.join(here, '../../src/generated/coverIcons.ts'), lines.join('\n'));
console.log(`${used.size} icons, ${Math.round(JSON.stringify(paths).length / 1024)} KB`);
