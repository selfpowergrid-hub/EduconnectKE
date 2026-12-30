import { useEffect, useRef, useState } from 'react';
import { processStudentPhoto } from '../../lib/imageProcessing';
import { usePhoto } from '../../lib/photos';
import { Button, Notice } from '../../ui';
import Face from './Face';

// To choose the photo of a learner. value: { blob } for a new one, { isRemoved }, or null when
// it stays as it is. It is saved together with the learner.
export default function PhotoBox({ learner, name, value, onChange }) {
  const file = useRef(null);
  const [preview, setPreview] = useState(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const choose = async (picture) => {
    if (!picture) return;
    setProblem('');
    setBusy(true);
    try {
      const blob = await processStudentPhoto(picture);
      setPreview(URL.createObjectURL(blob));
      onChange({ blob });
    } catch (error) {
      console.error('The photo could not be read:', error);
      setProblem(picture.size > 15 * 1024 * 1024 ? 'This file is larger than 15 MB.' : 'This file could not be read as a picture. Try a JPG or PNG file.');
    }
    setBusy(false);
  };

  const own = usePhoto(learner?.photo_path);
  const photo = value ? (value.blob ? preview : null) : own;
  const hasPhoto = value ? !!value.blob : !!learner?.photo_path;
  return (
    <div className="ln-photo">
      <Face isLarge {...{ name, photo }} />
      <div>
        <div className="ui-actions">
          <Button small busy={busy} onClick={() => file.current.click()}>{hasPhoto ? 'Change the photo' : 'Add a photo'}</Button>
          {hasPhoto && <Button small variant="quiet" onClick={() => onChange(learner?.photo_path ? { isRemoved: true } : null)}>Remove it</Button>}
        </div>
        <p className="ui-lead">It is cut to a square and made small by itself.</p>
        {problem && <Notice tone="bad">{problem}</Notice>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
    </div>
  );
}
