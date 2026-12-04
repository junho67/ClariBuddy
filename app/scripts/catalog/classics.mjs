/**
 * Well-known melodies, typed in by hand.
 *
 * Every tune here is traditional or by a composer long out of copyright.
 * They are written in whatever key was easiest to type; the catalog builder
 * moves each one into the range of the level it lands in.
 *
 * Same compact notation as src/data/repertoire.ts: <pitch><w|h|q|e|s>[.]
 * for a note, r<dur> for a rest, | for a bar line. Ids that match an entry in
 * src/data/library.ts share that song's saved progress.
 */
export const CLASSICS = [
  {
    id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', by: 'French folk', tempo: 100, timeSig: '4/4', famous: 3,
    score: `C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h | G4q G4q F4q F4q | E4q E4q D4h |
            G4q G4q F4q F4q | E4q E4q D4h | C4q C4q G4q G4q | A4q A4q G4h | F4q F4q E4q E4q | D4q D4q C4h`,
  },
  {
    id: 'mary-lamb', title: 'Mary Had a Little Lamb', by: 'American folk', tempo: 100, timeSig: '4/4', famous: 3,
    score: `E4q D4q C4q D4q | E4q E4q E4h | D4q D4q D4h | E4q G4q G4h | E4q D4q C4q D4q | E4q E4q E4q E4q | D4q D4q E4q D4q | C4w`,
  },
  {
    id: 'hot-cross-buns', title: 'Hot Cross Buns', by: 'English folk', tempo: 92, timeSig: '4/4', famous: 3,
    score: `E4q D4q C4h | E4q D4q C4h | C4e C4e C4e C4e D4e D4e D4e D4e | E4q D4q C4h`,
  },
  {
    id: 'frere-jacques', title: 'Frère Jacques', by: 'French folk', tempo: 104, timeSig: '4/4', famous: 3,
    score: `C4q D4q E4q C4q | C4q D4q E4q C4q | E4q F4q G4h | E4q F4q G4h |
            G4e A4e G4e F4e E4q C4q | G4e A4e G4e F4e E4q C4q | C4q G3q C4h | C4q G3q C4h`,
  },
  {
    id: 'london-bridge', title: 'London Bridge', by: 'English folk', tempo: 108, timeSig: '4/4', famous: 3,
    score: `G4q. A4e G4q F4q | E4q F4q G4h | D4q E4q F4h | E4q F4q G4h | G4q. A4e G4q F4q | E4q F4q G4h | D4h G4h | E4h C4h`,
  },
  {
    id: 'row-boat', title: 'Row, Row, Row Your Boat', by: 'English folk', tempo: 80, timeSig: '6/8', famous: 3,
    score: `C4q. C4q. | C4q D4e E4q. | E4q D4e E4q F4e | G4h. | C5e C5e C5e G4e G4e G4e | E4e E4e E4e C4e C4e C4e | G4q F4e E4q D4e | C4h.`,
  },
  {
    id: 'old-macdonald', title: 'Old MacDonald Had a Farm', by: 'American folk', tempo: 108, timeSig: '4/4', famous: 3,
    score: `C4q C4q C4q G3q | A3q A3q G3h | E4q E4q D4q D4q | C4h. G3q | C4q C4q C4q G3q | A3q A3q G3h | E4q E4q D4q D4q | C4w`,
  },
  {
    id: 'jingle-bells', title: 'Jingle Bells', by: 'James Pierpont', tempo: 112, timeSig: '4/4', famous: 3,
    score: `E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | E4q D4q D4q E4q | D4h G4h |
            E4q E4q E4h | E4q E4q E4h | E4q G4q C4q. D4e | E4w | F4q F4q F4q. F4e | F4q E4q E4q E4e E4e | G4q G4q F4q D4q | C4w`,
  },
  {
    id: 'ode-to-joy', title: 'Ode to Joy', by: 'Ludwig van Beethoven', tempo: 100, timeSig: '4/4', famous: 3,
    score: `E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | E4q. D4e D4h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h |
            D4q D4q E4q C4q | D4q E4e F4e E4q C4q | D4q E4e F4e E4q D4q | C4q D4q G3h | E4q E4q F4q G4q | G4q F4q E4q D4q | C4q C4q D4q E4q | D4q. C4e C4h`,
  },
  {
    id: 'yankee-doodle', title: 'Yankee Doodle', by: 'American folk', tempo: 112, timeSig: '2/4', famous: 3,
    score: `C4e C4e D4e E4e | C4e E4e D4e G3e | C4e C4e D4e E4e | C4q B3q | C4e C4e D4e E4e | F4e E4e D4e C4e | B3e G3e A3e B3e | C4q C4q |
            A3e. B3s A3e G3e | A3e B3e C4q | G3e. A3s G3e F3e | E3q G3q | A3e. B3s A3e G3e | A3e B3e C4e A3e | G3e C4e B3e D4e | C4q C4q`,
  },
  {
    id: 'oh-susanna', title: 'Oh! Susanna', by: 'Stephen Foster', tempo: 112, timeSig: '4/4', famous: 3,
    score: `C4e D4e | E4q G4q G4q. A4e | G4q E4q C4q. D4e | E4q E4q D4q C4q | D4h. C4e D4e | E4q G4q G4q. A4e | G4q E4q C4q. D4e | E4q E4q D4q D4q | C4h. rq |
            F4h F4h | A4q A4h A4q | G4q G4q E4q C4q | D4h. C4e D4e | E4q G4q G4q. A4e | G4q E4q C4q. D4e | E4q E4q D4q D4q | C4h.`,
  },
  {
    id: 'au-claire', title: 'Au Clair de la Lune', by: 'French folk', tempo: 96, timeSig: '4/4', famous: 3,
    score: `C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w | C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w |
            D4q D4q D4q D4q | A3h A3h | D4q C4q B3q A3q | G3w | C4q C4q C4q D4q | E4h D4h | C4q E4q D4q D4q | C4w`,
  },
  {
    id: 'lightly-row', title: 'Lightly Row', by: 'German folk', tempo: 104, timeSig: '4/4', famous: 2,
    score: `G4q E4q E4h | F4q D4q D4h | C4q D4q E4q F4q | G4q G4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | E4w |
            D4q D4q D4q D4q | D4q E4q F4h | E4q E4q E4q E4q | E4q F4q G4h | G4q E4q E4h | F4q D4q D4h | C4q E4q G4q G4q | C4w`,
  },
  {
    id: 'saints', title: 'When the Saints Go Marching In', by: 'American gospel', tempo: 120, timeSig: '4/4', famous: 3,
    score: `rq C4q E4q F4q | G4w | rq C4q E4q F4q | G4w | rq C4q E4q F4q | G4h E4h | C4h E4h | D4w |
            rq E4q E4q D4q | C4h. C4q | E4h G4h | G4q F4h. | rh E4q F4q | G4h E4h | C4h D4h | C4w`,
  },
  {
    id: 'happy-birthday', title: 'Happy Birthday to You', by: 'Patty & Mildred Hill', tempo: 100, timeSig: '3/4', famous: 3,
    score: `G3e. G3s | A3q G3q C4q | B3h G3e. G3s | A3q G3q D4q | C4h G3e. G3s | G4q E4q C4q | B3q A3q F4e. F4s | E4q C4q D4q | C4h`,
  },
  {
    id: 'brahms-lullaby', title: 'Lullaby (Wiegenlied)', by: 'Johannes Brahms', tempo: 76, timeSig: '3/4', famous: 3,
    score: `E4e E4e | G4h E4e E4e | G4h E4e G4e | C5q B4q. A4e | A4q G4q D4e E4e | F4q D4q D4e E4e | F4h D4e F4e | B4e A4e G4q B4q | C5h C4e C4e |
            C5h A4e F4e | G4h E4e C4e | F4q G4q A4q | G4h C4e C4e | C5h A4e F4e | G4h E4e C4e | F4q E4q D4q | C4h`,
  },
  {
    id: 'auld-lang-syne', title: 'Auld Lang Syne', by: 'Scottish folk', tempo: 92, timeSig: '4/4', famous: 3,
    score: `G3q | C4q. C4e C4q E4q | D4q. C4e D4q E4q | C4q. C4e E4q G4q | A4h. A4q | G4q. E4e E4q C4q | D4q. C4e D4q E4q | C4q. A3e A3q G3q | C4h. A4q |
            G4q. E4e E4q C4q | D4q. C4e D4q A4q | G4q. E4e E4q G4q | A4h. C5q | G4q. E4e E4q C4q | D4q. C4e D4q E4q | C4q. A3e A3q G3q | C4h.`,
  },
  {
    id: 'arirang', title: 'Arirang (아리랑)', by: 'Korean folk', tempo: 84, timeSig: '3/4', famous: 3,
    score: `D4q. E4e D4e E4e | G4q. A4e G4e A4e | B4q A4e B4e G4e E4e | D4q. E4e D4e E4e | G4q. A4e G4e A4e | B4e A4e G4e E4e D4e E4e | G4q. A4e G4q | G4h. |
            D5h D5q | D5q B4q A4q | B4q A4e B4e G4e E4e | D4q. E4e D4e E4e | G4q. A4e G4e A4e | B4e A4e G4e E4e D4e E4e | G4q. A4e G4q | G4h.`,
  },
  {
    id: 'sakura', title: 'Sakura, Sakura (さくら)', by: 'Japanese folk', tempo: 72, timeSig: '4/4', famous: 3,
    score: `A4q A4q B4h | A4q A4q B4h | A4q B4q C5q B4q | A4q B4e A4e F4h | E4q C4q E4q F4q | E4q E4e C4e B3h | A4q B4q C5q B4q | A4q B4e A4e F4h |
            E4q C4q E4q F4q | E4q E4e C4e B3h | A4q A4q B4h | A4q A4q B4h | E4q F4q B4e A4e F4q | E4w`,
  },
  {
    id: 'deck-the-halls', title: 'Deck the Halls', by: 'Welsh carol', tempo: 120, timeSig: '4/4', famous: 3,
    score: `G4q. F4e E4q D4q | C4q D4q E4q C4q | D4e E4e F4e D4e E4q. D4e | C4q B3q C4h | G4q. F4e E4q D4q | C4q D4q E4q C4q | D4e E4e F4e D4e E4q. D4e | C4q B3q C4h |
            D4q. E4e F4q D4q | E4q. F4e G4q D4q | E4e F#4e G4q A4e B4e C5q | B4q A4q G4h | G4q. F4e E4q D4q | C4q D4q E4q C4q | A4e A4e A4e A4e G4q. F4e | E4q D4q C4h`,
  },
  {
    id: 'merry-christmas', title: 'We Wish You a Merry Christmas', by: 'English carol', tempo: 132, timeSig: '3/4', famous: 3,
    score: `G3q | C4q C4e D4e C4e B3e | A3q A3q A3q | D4q D4e E4e D4e C4e | B3q G3q G3q | E4q E4e F4e E4e D4e | C4q A3q G3e G3e | A3q D4q B3q | C4h G3q |
            C4q C4q C4q | B3h B3q | C4q B3q A3q | G3h D4q | E4q D4q C4q | G4q G3q G3e G3e | A3q D4q B3q | C4h`,
  },
  {
    id: 'o-christmas-tree', title: 'O Christmas Tree', by: 'German carol', tempo: 96, timeSig: '3/4', famous: 2,
    score: `G3q | C4e. C4s C4q D4q | E4e. E4s E4q. E4e | D4e E4e F4q B3q | D4q C4q re G4e | G4e E4e A4q. G4e | G4e F4e F4q. F4e | F4e D4e G4q. F4e | F4e E4e E4q G3q |
            C4e. C4s C4q D4q | E4e. E4s E4q. E4e | D4e E4e F4q B3q | D4q C4h`,
  },
  {
    id: 'good-king-wenceslas', title: 'Good King Wenceslas', by: 'Piae Cantiones, 1582', tempo: 112, timeSig: '4/4', famous: 2,
    score: `C4q C4q C4q D4q | C4q C4q G3h | A3q G3q A3q B3q | C4h C4h | C4q C4q C4q D4q | C4q C4q G3h | A3q G3q A3q B3q | C4h C4h |
            G4q F4q E4q D4q | E4q D4q C4h | A3q G3q A3q B3q | C4h C4h | G3q G3q A3q B3q | C4q C4q D4h | G4q F4q E4q D4q | C4h F4h | C4w`,
  },
  {
    id: 'jolly-old-st-nicholas', title: 'Jolly Old Saint Nicholas', by: 'American carol', tempo: 108, timeSig: '4/4', famous: 2,
    score: `E4q E4q E4q E4q | D4q D4q D4h | C4q C4q C4q C4q | E4w | A3q A3q A3q A3q | G3q G3q C4h | D4q C4q D4q E4q | D4w |
            E4q E4q E4q E4q | D4q D4q D4h | C4q C4q C4q C4q | E4w | A3q A3q A3q A3q | G3q G3q C4h | D4q C4q D4q E4q | C4w`,
  },
  {
    id: 'clementine', title: 'Oh My Darling, Clementine', by: 'American folk', tempo: 104, timeSig: '3/4', famous: 2,
    score: `C4e. C4s | C4q G3q E4e. E4s | E4q C4q C4e E4e | G4q. G4e F4e E4e | D4h D4e E4e | F4q F4q E4e D4e | E4q C4q C4e E4e | D4q G3q B3e D4e | C4h`,
  },
  {
    id: 'skip-to-my-lou', title: 'Skip to My Lou', by: 'American folk', tempo: 116, timeSig: '4/4', famous: 2,
    score: `E4q E4q C4q C4q | E4q E4q G4h | D4q D4q B3q B3q | D4q D4q F4h | E4q E4q C4q C4q | E4q E4q G4h | D4q E4e F4e E4q D4q | C4h C4h`,
  },
  {
    id: 'pop-goes-the-weasel', title: 'Pop! Goes the Weasel', by: 'English folk', tempo: 96, timeSig: '6/8', famous: 2,
    score: `C4q C4e D4q D4e | E4e G4e E4e C4q. | C4q C4e D4q D4e | E4q. C4q. | C4q C4e D4q D4e | E4e G4e E4e C4q. | A4q. D4q F4e | E4q. C4q.`,
  },
  {
    id: 'itsy-bitsy-spider', title: 'Itsy Bitsy Spider', by: 'American folk', tempo: 92, timeSig: '6/8', famous: 2,
    score: `G3e | C4q C4e C4q D4e | E4q. E4q E4e | D4q C4e D4q E4e | C4h. | E4q. E4q F4e | G4q. G4q. | F4q E4e F4q G4e | E4h. |
            C4q. C4q D4e | E4q. E4q. | D4q C4e D4q E4e | C4q. rq G3e | C4q C4e C4q D4e | E4q. E4q E4e | D4q C4e D4q E4e | C4h.`,
  },
  {
    id: 'farmer-in-the-dell', title: 'The Farmer in the Dell', by: 'English folk', tempo: 96, timeSig: '6/8', famous: 1,
    score: `G3e | C4q C4e C4q C4e | C4q. rq D4e | E4q E4e E4q E4e | E4q. E4q. | G4q. G4q A4e | G4q E4e C4q D4e | E4q E4e D4q D4e | C4h`,
  },
  {
    id: 'alouette', title: 'Alouette', by: 'French-Canadian folk', tempo: 112, timeSig: '4/4', famous: 2,
    score: `C4q. D4e E4q E4q | D4e C4e D4e E4e C4q G3q | C4q. D4e E4q E4q | D4e C4e D4e E4e C4h`,
  },
  {
    id: 'my-bonnie', title: 'My Bonnie Lies over the Ocean', by: 'Scottish folk', tempo: 108, timeSig: '3/4', famous: 2,
    score: `G3q | E4q. D4e C4q | D4q C4q A3q | G3h E3q | rh G3q | E4q. D4e C4q | C4q B3q C4q | D4h. | rh G3q |
            E4q. D4e C4q | D4q C4q A3q | G3h E3q | rh G3q | A3q D4q C4q | B3q A3q B3q | C4h.`,
  },
  {
    id: 'fur-elise', title: 'Für Elise', by: 'Ludwig van Beethoven', tempo: 60, timeSig: '3/8', famous: 3,
    score: `E5s D#5s | E5s D#5s E5s B4s D5s C5s | A4e rs C4s E4s A4s | B4e rs E4s G#4s B4s | C5e rs E4s E5s D#5s |
            E5s D#5s E5s B4s D5s C5s | A4e rs C4s E4s A4s | B4e rs E4s C5s B4s | A4q`,
  },
  {
    id: 'eine-kleine', title: 'Eine kleine Nachtmusik', by: 'Wolfgang Amadeus Mozart', tempo: 120, timeSig: '4/4', famous: 3,
    score: `G4q re D4e G4q re D4e | G4e D4e G4e B4e D5q rq | C5q re A4e C5q re A4e | C5e A4e F#4e A4e D4q rq`,
  },
  {
    id: 'can-can', title: 'Can-Can', by: 'Jacques Offenbach', tempo: 132, timeSig: '2/4', famous: 3,
    score: `C4q C4q | D4e F4e E4e D4e | G4q G4q | G4e A4e E4e F4e | D4q D4q | D4e F4e E4e D4e | C4e C5e B4e A4e | G4e F4e E4e D4e |
            C4q C4q | D4e F4e E4e D4e | G4q G4q | G4e A4e E4e F4e | D4q D4q | D4e F4e E4e D4e | C4e G4e D4e E4e | C4q rq`,
  },
  {
    id: 'mountain-king', title: 'In the Hall of the Mountain King', by: 'Edvard Grieg', tempo: 108, timeSig: '4/4', famous: 3,
    score: `A3e B3e C4e D4e E4e C4e E4q | D#4e B3e D#4q D4e Bb3e D4q | A3e B3e C4e D4e E4e C4e E4e A4e | G4e E4e C4e E4e G4h |
            A3e B3e C4e D4e E4e C4e E4q | D#4e B3e D#4q D4e Bb3e D4q | A3e B3e C4e D4e E4e C4e E4e A4e | G4e E4e C4e E4e A4h`,
  },
  {
    id: 'morning-mood', title: 'Morning Mood', by: 'Edvard Grieg', tempo: 60, timeSig: '6/8', famous: 3,
    score: `G4e E4e D4e C4e D4e E4e | G4e E4e D4e C4e D4s E4s D4s E4s | G4e E4e G4e A4e E4e A4e | G4e E4e D4e C4q. |
            G4e E4e D4e C4e D4e E4e | G4e E4e D4e C4e D4s E4s D4s E4s | G4e E4e G4e A4e E4e A4e | G4e E4e D4e C4q.`,
  },
  {
    id: 'surprise-symphony', title: 'Surprise Symphony', by: 'Joseph Haydn', tempo: 96, timeSig: '2/4', famous: 2,
    score: `C4e C4e E4e E4e | G4e G4e E4q | F4e F4e D4e D4e | B3e B3e G3q | C4e C4e E4e E4e | G4e G4e E4q | C5e C5e F#4e F#4e | G4q rq`,
  },
  {
    id: 'vivaldi-spring', title: 'Spring (The Four Seasons)', by: 'Antonio Vivaldi', tempo: 100, timeSig: '4/4', famous: 3,
    score: `C4e | E4e E4e E4e D4s C4s G4q. G4s F4s | E4e E4e E4e D4s C4s G4q. G4s F4s | E4e F4s G4s F4e E4e D4h`,
  },
  {
    id: 'toreador', title: 'Toreador Song', by: 'Georges Bizet', tempo: 108, timeSig: '4/4', famous: 3,
    score: `C5q D5e. C5s A4q A4q | A4e. G4s A4e. Bb4s A4h | Bb4q G4e. C5s A4h | F4q D4e. G4s C4h`,
  },
  {
    id: 'the-entertainer', title: 'The Entertainer', by: 'Scott Joplin', tempo: 84, timeSig: '2/4', famous: 3,
    score: `D4s D#4s | E4s C5e E4s C5e E4s C5s | C5q rs C5s D5s D#5s | E5s C5s D5s E5e B4s D5e | C5h |
            rq re D4s D#4s | E4s C5e E4s C5e E4s C5s | C5q. A4s G4s | F#4s A4s C5s E5e D5s C5s A4s | D5h`,
  },
  {
    id: 'korobeiniki', title: 'Korobeiniki', by: 'Russian folk', tempo: 132, timeSig: '4/4', famous: 3,
    score: `E5q B4e C5e D5q C5e B4e | A4q A4e C5e E5q D5e C5e | B4q. C5e D5q E5q | C5q A4q A4h |
            re D5q F5e A5q G5e F5e | E5q. C5e E5q D5e C5e | B4q B4e C5e D5q E5q | C5q A4q A4h`,
  },
  {
    id: 'mozart-40', title: 'Symphony No. 40', by: 'Wolfgang Amadeus Mozart', tempo: 108, timeSig: '4/4', famous: 3,
    score: `Eb5e D5e | D5q Eb5e D5e D5q Eb5e D5e | D5q Bb5q rq Bb5e A5e | G5q G5e F5e Eb5q Eb5e D5e | C5q C5q rq D5e C5e |
            C5q D5e C5e C5q D5e C5e | C5q A5q rq A5e G5e | F#5q F#5e Eb5e D5q D5e C5e | Bb4q Bb4q rq`,
  },
  {
    id: 'rondo-alla-turca', title: 'Rondo alla Turca', by: 'Wolfgang Amadeus Mozart', tempo: 120, timeSig: '2/4', famous: 3,
    score: `B4s A4s G#4s A4s | C5e re D5s C5s B4s C5s | E5e re F5s E5s D#5s E5s | B5s A5s G#5s A5s B5s A5s G#5s A5s | C6q A5e C6e |
            B5e A5e G5e A5e | B5e A5e G5e A5e | B5e A5e G5e F#5e | E5q`,
  },
  {
    id: 'jesu-joy', title: "Jesu, Joy of Man's Desiring", by: 'Johann Sebastian Bach', tempo: 66, timeSig: '9/8', famous: 3,
    score: `re G4e A4e B4e D5e C5e C5e E5e D5e | D5e G5e F#5e G5e D5e B4e G4e A4e B4e | C5e D5e E5e D5e C5e B4e A4e B4e G4e | F#4e G4e A4e D4e F#4e A4e C5e B4e A4e |
            B4e G4e A4e B4e D5e C5e C5e E5e D5e | D5e G5e F#5e G5e D5e B4e G4e A4e B4e | E4e D5e C5e B4e A4e G4e D4e G4e F#4e | G4q.`,
  },
];
