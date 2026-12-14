import { useState } from 'react';
import Header from './components/Header/Header';
import RoomForm from './components/RoomForm/RoomForm';
import RoomPreview from './components/RoomPreview/RoomPreview';
import type { Room } from './types';
import styles from './App.module.scss';
import samplePlan from './living-room.svg';

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);

  return (
    <div className={styles.app}>
      <Header />
      <main className={styles.workspace}>
        <section className={styles.panel} aria-labelledby="form-title">
          <h2 id="form-title" className={styles.panelTitle}>
            Параметри
          </h2>
          <RoomForm onGenerate={setRooms} />
        </section>

        <section className={styles.panel} aria-labelledby="plan-title">
          <h2 id="plan-title" className={styles.panelTitle}>
            План
          </h2>
          {rooms.length === 0 ? (
            <>
              <figure className={styles.sample}>
                <img
                  src={samplePlan}
                  alt="Приклад плану вітальні з диваном біля стіни і столом біля вікна"
                />
                <figcaption>
                  <span>Приклад: вітальня</span>
                  <span>20 м²</span>
                </figcaption>
              </figure>
              <p className={styles.note}>
                Задайте кімнату у формі й натисніть «Згенерувати план».
              </p>
            </>
          ) : (
            <>
              <div className={styles.plans}>
                {rooms.map((room) => (
                  <RoomPreview key={room.id} room={room} />
                ))}
              </div>
              <p className={styles.note}>
                Поки що це контур кімнати в масштабі. Зони й меблі з’являться
                тут, коли буде готовий генератор.
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
