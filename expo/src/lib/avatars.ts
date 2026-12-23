/** Ingebouwde 3D-avatars (eigen ontwerp, gemaakt met tools/make_avatars.sh). Eerst superhelden, dan filmfiguren. */
export const AVATARS: Record<string, number> = {
  'film:01': require('../../assets/avatars/film01.jpg'),
  'film:02': require('../../assets/avatars/film02.jpg'),
  'film:03': require('../../assets/avatars/film03.jpg'),
  'film:04': require('../../assets/avatars/film04.jpg'),
  'film:05': require('../../assets/avatars/film05.jpg'),
  'film:06': require('../../assets/avatars/film06.jpg'),
  'film:07': require('../../assets/avatars/film07.jpg'),
  'film:08': require('../../assets/avatars/film08.jpg'),
  'film:09': require('../../assets/avatars/film09.jpg'),
  'film:10': require('../../assets/avatars/film10.jpg'),
  'film:11': require('../../assets/avatars/film11.jpg'),
  'film:12': require('../../assets/avatars/film12.jpg'),
  'avatar:01': require('../../assets/avatars/avatar01.jpg'),
  'avatar:02': require('../../assets/avatars/avatar02.jpg'),
  'avatar:03': require('../../assets/avatars/avatar03.jpg'),
  'avatar:04': require('../../assets/avatars/avatar04.jpg'),
  'avatar:05': require('../../assets/avatars/avatar05.jpg'),
  'avatar:06': require('../../assets/avatars/avatar06.jpg'),
  'avatar:07': require('../../assets/avatars/avatar07.jpg'),
  'avatar:08': require('../../assets/avatars/avatar08.jpg'),
  'avatar:09': require('../../assets/avatars/avatar09.jpg'),
  'avatar:10': require('../../assets/avatars/avatar10.jpg'),
  'avatar:11': require('../../assets/avatars/avatar11.jpg'),
  'avatar:12': require('../../assets/avatars/avatar12.jpg'),
  'avatar:13': require('../../assets/avatars/avatar13.jpg'),
  'avatar:14': require('../../assets/avatars/avatar14.jpg'),
  'avatar:15': require('../../assets/avatars/avatar15.jpg'),
  'avatar:16': require('../../assets/avatars/avatar16.jpg'),
};

export const AVATAR_IDS = Object.keys(AVATARS);

/** Bron voor een profielafbeelding: ingebouwde avatar of eigen foto. */
export const avatarSource = (image: string) => AVATARS[image] ?? image;
