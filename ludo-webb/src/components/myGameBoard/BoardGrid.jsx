import { useEffect, useRef, useState } from "react";
import BaseArea from "./BaseArea";
import CellArea from "./CellArea";
import HomeArea from "./HomeArea";
 
const BoardGrid = ({
  diceValue,
  myColor,
  pawnsGroupedByPlayer,
  onPawnClick,
  activePlayers,
  turnState,
  turnSecondsLeft,
  socket,
  isViewOnly,
  onJoinAsActive,
  showBannerMessage,
  boardId,
  currentDiceValue,
  loggedInMrStats
}) => {
  const cornerMap = {
    blue: { TL: "red", TR: "green", BL: "blue", BR: "yellow" },
    red: { TL: "green", TR: "yellow", BL: "red", BR: "blue" },
    yellow: { TL: "blue", TR: "red", BL: "yellow", BR: "green" },
    green: { TL: "yellow", TR: "blue", BL: "green", BR: "red" },
  };
 
  const areaIdMap = {
    blue: { top: 3, midL: 2, midR: 4, bottom: 1 },
    red: { top: 4, midL: 3, midR: 1, bottom: 2 },
    yellow: { top: 2, midL: 1, midR: 3, bottom: 4 },
    green: { top: 1, midL: 4, midR: 2, bottom: 3 },
  };
 
  const { TL, TR, BL, BR } = cornerMap[myColor];
  const { top, midL, midR, bottom } = areaIdMap[myColor];
 const [pushSubscription, setPushSubscription] = useState(null);
 
   // ✅ Register Service Worker and Subscribe to Push
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      console.log('⚠️ Push notifications not supported');
      return;
    }
 
    const registerServiceWorker = async () => {
      try {
        // Register service worker
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log('✅ Service Worker registered:', registration);
 
        // Wait for service worker to be ready
        await navigator.serviceWorker.ready;
 
        // Request notification permission
        const permission = await Notification.requestPermission();
        console.log('📢 Notification permission:', permission);
 
        if (permission !== 'granted') {
          console.log('⚠️ Notification permission denied');
          return;
        }
 
        // Subscribe to push notifications
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array('BDyQ27_qhEhphpgNWPbBZzZKd3v9psfvI-TT74KFe0SuNlcwaE2KK4rM91G0ydh5oMczacSZhTeK9q-7UJi4hM8') // ✅ Add your VAPID public key
        });
 
        console.log('✅ Push subscription:', subscription);
        setPushSubscription(subscription);
 
        // Send subscription to backend
        if (socket) {
          socket.emit('savePushSubscription', {
            subscription: subscription.toJSON(),
            boardId: boardId
          });
        }
 
      } catch (error) {
        console.error('❌ Service Worker registration failed:', error);
      }
    };
 
    registerServiceWorker();
  }, [socket, boardId]);
 
  // Helper function to convert VAPID key
  const urlBase64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');
   
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
   
    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  };
 
  const joinSoundRef = useRef(null);
 
  // ✅ Request notification permission on mount
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then(permission => {
        console.log('📢 Notification permission:', permission);
      });
    }
  }, []);
 
  // ✅ Initialize join sound
  useEffect(() => {
    console.log("checkingg notifincationnn")
    joinSoundRef.current = new Audio('/sound/Notification.mp3');
    joinSoundRef.current.volume = 0.7;
    joinSoundRef.current.preload = 'auto';
   
    return () => {
      if (joinSoundRef.current) {
        joinSoundRef.current.pause();
        joinSoundRef.current = null;
      }
    };
  }, []);
 
  // ✅ SINGLE listener for player join events
  useEffect(() => {
    if (!socket || !boardId) {
      console.log('⚠️ Socket or boardId missing:', { socket: !!socket, boardId });
      return;
    }
 
    console.log('✅ [BoardGrid] Setting up playerJoined listener');
 
    const handlePlayerJoined = (data) => {
      console.log('========================================');
      console.log('🎯 [BoardGrid] Player joined:', data.playerName);
      console.log('Current visibility:', document.visibilityState);
      console.log('========================================');
     
      const isAppVisible = document.visibilityState === 'visible';
     
      if (isAppVisible) {
        console.log('📱 App is VISIBLE - playing sound');
        // ✅ App is in foreground - play sound
        if ((data?.success || data?.playerName) && joinSoundRef.current) {
          joinSoundRef.current.currentTime = 0;
          joinSoundRef.current.play()
            .then(() => console.log('🔊 Join sound played'))
            .catch(err => {
              console.error('❌ Join sound failed:', err);
              // Fallback to notification if sound fails
              showJoinNotification(data);
            });
        }
      } else {
        console.log('📱 App is HIDDEN - showing notification');
        // ✅ App is in background - show notification
        showJoinNotification(data);
      }
    };
 
    const showJoinNotification = (data) => {
      console.log('🔔 Attempting to show notification');
     
      if ('Notification' in window && Notification.permission === 'granted') {
        console.log('✅ Creating notification for:', data.playerName);
       
        try {
          const notification = new Notification('Player Joined! 🎲', {
            body: `${data.playerName || 'A player'} joined the game`,
            icon: '/gameAssets/logo.png',
            badge: '/gameAssets/badge.png',
            tag: 'player-join', // Same tag for all
            renotify: true, // Force show even with same tag
            vibrate: [200, 100, 200, 100, 200],
            requireInteraction: false,
            silent: false,
          });
         
          console.log('✅ Notification created successfully');
         
          // Auto-close after 4 seconds
          setTimeout(() => {
            console.log('Closing notification');
            notification.close();
          }, 4000);
         
          // Handle notification click
          notification.onclick = () => {
            console.log('Notification clicked');
            window.focus();
            notification.close();
          };
         
          notification.onerror = (err) => {
            console.error('❌ Notification error:', err);
          };
         
        } catch (err) {
          console.error('❌ Exception creating notification:', err);
        }
       
      } else {
        console.log('⚠️ Cannot show notification');
        console.log('- Notification API:', 'Notification' in window);
        console.log('- Permission:', Notification?.permission);
      }
    };
 
    socket.on("playerJoined", handlePlayerJoined);
 
    return () => {
      console.log('🧹 [BoardGrid] Cleaning up playerJoined listener');
      socket.off("playerJoined", handlePlayerJoined);
    };
  }, [socket, boardId]);
 
  return (
    <>
      <div
        className="
          grid
          grid-cols-[1fr_0.5fr_1fr]
          grid-rows-[1fr_0.5fr_1fr]
          w-full aspect-square
        "
      >
        {/* Top row */}
        <BaseArea
          {...{
            diceValue : currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            activePlayers,
            turnState,
            turnSecondsLeft,
            isViewOnly,
            onJoinAsActive,
            socket,
            boardId,
            loggedInMrStats
          }}
          color={TL}
          position="topLeft"
        />
 
        <CellArea
          {...{
            // diceValue,
            currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            socket,
            isViewOnly,
            showBannerMessage,
          }}
          areaId={top}
          position="top"
        />
 
        <BaseArea
          {...{
            diceValue: currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            activePlayers,
            turnState,
            turnSecondsLeft,
            isViewOnly,
            onJoinAsActive,
            socket,
            boardId,
            loggedInMrStats
          }}
          color={TR}
          position="topRight"
        />
 
        {/* Middle row */}
        <CellArea
          {...{
            // diceValue,
            currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            socket,
            isViewOnly,
            showBannerMessage,
          }}
          areaId={midL}
          position="left"
        />
 
        <HomeArea pawnsGroupedByPlayer={pawnsGroupedByPlayer} />
 
        <CellArea
          {...{
            // diceValue,
            currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            socket,
            isViewOnly,
            showBannerMessage,
          }}
          areaId={midR}
          position="right"
        />
 
        {/* Bottom row */}
        <BaseArea
          {...{
            diceValue : currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            activePlayers,
            turnState,
            turnSecondsLeft,
            isViewOnly,
            onJoinAsActive,
            socket,
            boardId,
            loggedInMrStats
          }}
          color={BL}
          position="bottomLeft"
        />
 
        <CellArea
          {...{
            // diceValue,
            currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            socket,
            isViewOnly,
            showBannerMessage,
          }}
          areaId={bottom}
          position="bottom"
        />
 
        <BaseArea
          {...{
            diceValue : currentDiceValue,
            pawnsGroupedByPlayer,
            onPawnClick,
            activePlayers,
            turnState,
            turnSecondsLeft,
            isViewOnly,
            onJoinAsActive,
            socket,
            boardId,
            loggedInMrStats
          }}
          color={BR}
          position="bottomRight"
        />
      </div>
    </>
  );
};
 
export default BoardGrid;
 
 
