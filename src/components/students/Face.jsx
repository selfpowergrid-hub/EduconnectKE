import { useState } from 'react';
import { getStudentPhotoUrl } from '../../lib/imageProcessing';
import { initials } from '../../shell/words';
import './learners.css';

// The photo of a learner, or the first letters of their name. photo: an address in place of
// the one on record; null: none.
export default function Face({ learner, name, photo = getStudentPhotoUrl(learner?.photo_path), isLarge = false }) {
  const [broken, setBroken] = useState(null); // the address that gave no picture
  const look = `ln-face${isLarge ? ' ln-face-large' : ''}`;
  if (photo && photo !== broken) return <img className={look} src={photo} alt="" loading="lazy" onError={() => setBroken(photo)} />;
  return <span className={look} aria-hidden="true">{initials(name)}</span>;
}
