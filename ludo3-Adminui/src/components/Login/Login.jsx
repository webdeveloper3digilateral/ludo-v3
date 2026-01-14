import React, { useState } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import "./Login.css";
import axios from "axios";
import Image from "../../assets/LUDO_PNG_LOGOO.png";

const BASE_URL =
  import.meta.env.VITE_API_URL || "https://qrqvsrcm-4500.inc1.devtunnels.ms";

function Login() {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId || !password) {
      toast.error("Please enter both user ID and password");
      return;
    }

    setIsLoading(true);
    try {
      const { data, status } = await axios.post(`${BASE_URL}/api/auth/login`, {
        userId,
        password,
      });
      console.log(data.user);

      if (status !== 200) throw new Error("Login failed");

      const { token, user } = data;

      localStorage.setItem("token", token);
      if (user) {
        localStorage.setItem("user", JSON.stringify(user));
        // Store UserId for navigation (use adminId if available, otherwise use id)
        const userIdToStore = user.adminId || user.id || userId;
        if (userIdToStore) {
          localStorage.setItem("UserId", userIdToStore);
        }
      }

      toast.success("Login successful!", { id: "loginSuccess" });

      // Redirect or update UI after successful login
      navigate(`/dashboard/${userId}`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Login failed", {
        id: "loginError",
      });
      console.error("Login error:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      {/* // new UI  */}

      <div class="h-screen flex">
        <div
          class="hidden lg:flex w-full lg:w-1/2 login_img_section
          justify-around items-center"
        >
          <div
            class=" 
                  bg-black 
                  opacity-20 
                  inset-0 
                  z-0"
          ></div>
          {/* <div class="w-full mx-auto px-20 flex-col items-center space-y-6 bg-gradient-to-l from-customGradientStart to-customGradientEnd h-screen"> */}
          <div
            className="
    w-full mx-auto px-20 flex-col items-center space-y-6 h-screen
    bg-[url('/bgMain.png')]
    bg-cover bg-center bg-no-repeat
  "
          >
            <div class="flex justify-center lg:justify-start mt-6">
              <div className="flex justify-center items-center flex-col  ">
                <img src={Image} alt="" width="380" className="mt-60 ml-10" />
                {/* <h1 class="text-gray-800 font-bold text-2xl mb-4">Login</h1> */}
                {/* <p class="text-lg font-bold text-gray-600 mb-8 text-center">
                  Welcome back! Please login to your account.
                </p> */}
              </div>
            </div>
          </div>
        </div>
        <div class="flex w-full lg:w-1/2 justify-center items-center bg-white space-y-8">
          <div class="w-full px-8 md:px-32 lg:px-24">
            <div className="flex justify-center items-center flex-col mt-[-110px]  ">
              {/* <h1 class="text-gray-800 font-bold text-2xl mb-1 text-center">Selecta Digital Prescription Tracker</h1> */}
            </div>

            <form class=" rounded-md pt-9">
              {/* <div className="flex justify-center items-center flex-col  ">
                <img src={Image} alt="" width="220" className="mb-10 mt-10" />

              </div> */}

              <label htmlFor="" className="font-bold ml-3">
                {" "}
                User Id
              </label>
              <div class="flex items-center border-2 mb-8 py-2 px-3 rounded-full">
                <input
                  id="email"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  class=" pl-2 w-full outline-none border-none"
                  type="email"
                  name="email"
                  placeholder=""
                />
              </div>

              <label htmlFor="" className="font-bold ml-3">
                Password
              </label>
              <div class="flex items-center border-2 sm:mb-0 py-2 px-3 rounded-full ">
                <input
                  class="pl-2 w-full outline-none border-none"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  name="password"
                  id="password"
                  placeholder=""
                />
                <img src="/src/assets/padlock.png" alt="" />
              </div>

              {/* <div class="flex justify-end mt-2">
                <span class="text-sm ml-2 text-gray-400 hover:text-blue-500 cursor-pointer hover:-translate-y-1 duration-500 transition-all">
                  Forgot Password ?
                </span>
              </div> */}

              <div className="flex justify-center items-center">
                <button
                  type="submit"
                  onClick={handleSubmit}
                  class="block w-[200px] bg-gradient-to-r from-[#1c3a82] to-[#000078] shadow-sm mt-10  py-2 rounded-full  hover:-translate-y-1 transition-all duration-500 text-white text-[18px] mb-2"
                >
                  Login
                </button>
              </div>
              {/* <div className="flex justify-center items-start mt-10">
                <img
                  src="https://digilateral.com/images/digilogo.png"
                  alt="POB"
                  className="w-[220px]"
                />
              </div> */}
            </form>
          </div>
        </div>
      </div>
    </>
  );
}

export default Login;
