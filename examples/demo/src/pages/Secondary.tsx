import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonPage,
  IonTitle,
  IonToolbar,
} from '@ionic/react';
import { arrowBackSharp, chevronBack } from 'ionicons/icons';

import './Secondary.css';

interface Props {
  onBack: () => void;
}

const Secondary: React.FC<Props> = ({ onBack }) => (
  <IonPage>
    <IonHeader>
      <IonToolbar>
        <IonButtons slot="start">
          <IonButton aria-label="Back" onClick={onBack}>
            <IonIcon slot="icon-only" ios={chevronBack} md={arrowBackSharp} />
          </IonButton>
        </IonButtons>
        <IonTitle>Secondary Screen</IonTitle>
      </IonToolbar>
    </IonHeader>
    <IonContent>
      <div className="secondary-body">Secondary Screen</div>
    </IonContent>
  </IonPage>
);

export default Secondary;
