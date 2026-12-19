// These names resolve to APK assets copied by withMascotAnimations during Expo prebuild.
export const motions = ['zippy', 'folio', 'inky'].flatMap((who) =>
  ['idle', 'tap', 'focus', 'hint', 'win'].map((pose) => 'mascots/' + who + '-' + pose + '.json'),
)
