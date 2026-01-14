import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
 
export const Splash = () => {
  const navigate = useNavigate();
 
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, []);
 
  const handleClick = () => {
    const isLoggedIn = localStorage.getItem("user");
    if (isLoggedIn) {
      navigate("/play");
    } else {
      navigate("/login");
    }
  };
 
  return (
    <div
      className="fixed inset-0 bg-center bg-no-repeat bg-cover overflow-hidden"
      style={{ backgroundImage: "url('/newAssets/Layer1copy.png')" }}
    >
      {/* Content wrapper */}
      <div className="relative w-full h-full flex flex-col items-center">
        {/* Logo - Responsive sizing using vw and max-width */}
        {/* <img
          src="/newAssets/LUDO_PNG_LOGOO.png"
          alt="logo"
          className="w-[45vw] max-w-[200px] min-w-[150px] mt-[8vh] ml-6"
        /> */}
 
        {/* Character - Positioned at bottom, responsive sizing */}
        {/* <img
          src="/newAssets/Layer1copy.png"
          alt="character"
          className="absolute bottom-[8vh] w-[80vw] max-w-[400px] left-1/2 -translate-x-1/2"
        /> */}
 
        {/* LEFT SIDE FLOATING ICONS - Using vh/vw for positioning */}
        {/* <img
          src="/newAssets/Reciept.png"
          alt="receipt"
          className="absolute w-[12vw] max-w-[60px] min-w-[40px] left-[8vw] top-[22vh]"
        />
        <img
          src="/newAssets/Kill.png"
          alt="kill"
          className="absolute w-[9vw] max-w-[45px] min-w-[32px] left-[18vw] top-[35vh]"
        />
        <img
          src="/newAssets/DicePlus.png"
          alt="dice plus"
          className="absolute w-[9vw] max-w-[45px] min-w-[32px] left-[12vw] top-[42vh]"
        />
        <img
          src="/newAssets/Step.png"
          alt="step"
          className="absolute w-[10vw] max-w-[50px] min-w-[36px] left-[6vw] top-[48vh]"
        /> */}
 
        {/* RIGHT SIDE FLOATING ICONS - Using vh/vw for positioning */}
        {/* <img
          src="/newAssets/YellowCoin.png"
          alt="yellow coin"
          className="absolute w-[9vw] max-w-[45px] min-w-[32px] right-[14vw] top-[28vh]"
        />
        <img
          src="/newAssets/BlueCoin.png"
          alt="blue coin"
          className="absolute w-[7vw] max-w-[35px] min-w-[24px] right-[22vw] top-[33vh] rotate-13"
        />
        <img
          src="/newAssets/Heart.png"
          alt="heart"
          className="absolute w-[9vw] max-w-[45px] min-w-[32px] right-[10vw] top-[37vh]"
        />
        <img
          src="/newAssets/DiceMinus.png"
          alt="dice minus"
          className="absolute w-[9vw] max-w-[45px] min-w-[32px] right-[9vw] top-[46vh]"
        />
        <img
          src="/newAssets/GreenCoin.png"
          alt="green coin"
          className="absolute w-[9vw] max-w-[45px] min-w-[32px] right-[18vw] top-[51vh] rotate-9"
        /> */}
      </div>
 
      {/* Button - Centered and responsive */}
      <div
        onClick={handleClick}
        className="absolute bottom-[10vh] left-1/2 -translate-x-1/2 cursor-pointer active:scale-95 transition-transform"
      >
        <img
          src="/newAssets/ludoFinalButton.png"
          alt="start button"
          className="w-[35vw] max-w-[150px] min-w-[120px]"
        />
      </div>
    </div>
  );
};
 
 