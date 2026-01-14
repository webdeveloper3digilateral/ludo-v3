import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";

const BASE_URL = import.meta.env.VITE_API_URL || "http://192.168.1.5:4500";

const todayISO = () => new Date().toISOString().slice(0, 10);

const specialityOptions = [
  { key: 'Anesthesiology', value: 'Anesthesiology' },
  { key: 'Cardiology', value: 'Cardiology' },
  { key: 'Critical Care', value: 'Critical Care' },
  { key: 'Dermatology', value: 'Dermatology' },
  { key: 'Diabetes', value: 'Diabetes' },
  { key: 'Emergency Medicine', value: 'Emergency Medicine' },
  { key: 'Endocrinology', value: 'Endocrinology' },
  { key: 'Gastroenterology', value: 'Gastroenterology' },
  { key: 'General Practice', value: 'General Practice' },
  { key: 'Gynecology', value: 'Gynecology' },
  { key: 'Hematology', value: 'Hematology' },
  { key: 'Internal Medicine', value: 'Internal Medicine' },
  { key: 'Multispeciality', value: 'Multispeciality' },
  { key: 'Nephrology', value: 'Nephrology' },
  { key: 'Neurology', value: 'Neurology' },
  { key: 'Obstetrics', value: 'Obstetrics' },
  { key: 'Oncology', value: 'Oncology' },
  { key: 'Ophthalmology', value: 'Ophthalmology' },
  { key: 'Orthopedics', value: 'Orthopedics' },
  { key: 'Otolaryngology', value: 'Otolaryngology' }, 
  { key: 'Pediatrics', value: 'Pediatrics' },
  { key: 'Pulmonology', value: 'Pulmonology' },
  { key: 'Rheumatology', value: 'Rheumatology' },
  { key: 'Surgery', value: 'Surgery' },
  { key: 'Urology', value: 'Urology' },
];

const prescriptionInitialState = {
  uploadImage: null,
  brandName: "",
  brandId: "",
  noRxns: "",
  drName: "",
  speciality: "",
  mobNo: "",
  scCode: "",
  rxnDuration: "",
  defaultRxnDuration: "",
};

const pobInitialState = {
  uploadImage: null,
  brandName: "",
  brandId: "",
  noOfUnits: "",
  allValue: "",
  drName: "",
  speciality: "",
  mobNo: "",
  scCode: "",
  chemistName: "",
  rxnDuration: "",
  defaultRxnDuration: "",
};

const campInitialState = {
  uploadImage: null,
  campName: "",
  campId: "",
  noOfCamps: "",
  drName: "",
  speciality: "",
  mobNo: "",
  scCode: "",
  defaultFactor: "",
};

const Upload = () => {
  const [user] = useState(() => {
    try {
      const stored =
        typeof globalThis.window !== "undefined"
          ? globalThis.localStorage.getItem("user")
          : null;
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token] = useState(() => {
    try {
      return typeof globalThis.window !== "undefined"
        ? globalThis.localStorage.getItem("token")
        : null;
    } catch {
      return null;
    }
  });

  const [uploadTypes, setUploadTypes] = useState([]);
  const [fetchingTypes, setFetchingTypes] = useState(false);
  const [uploadType, setUploadType] = useState("");
  const [selectedTypeConfig, setSelectedTypeConfig] = useState(null);
  const [values, setValues] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [brandOptions, setBrandOptions] = useState([]);
  const [fetchingBrands, setFetchingBrands] = useState(false);
  const [campOptions, setCampOptions] = useState([]);
  const [fetchingCamps, setFetchingCamps] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState(null);
  const [selectedCamp, setSelectedCamp] = useState(null);
  const fileInputRef = useRef(null);

  // Fetch upload types from backend
  useEffect(() => {
    let cancelled = false;

    const fetchUploadTypes = async () => {
      if (!token) return;
      try {
        setFetchingTypes(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/uploadTypes`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const types = Array.isArray(data) 
            ? data 
            : Array.isArray(data?.data) 
            ? data.data 
            : Array.isArray(data?.uploadTypes) 
            ? data.uploadTypes 
            : [];
          
          // Filter only active types and sort by displayOrder
          const activeTypes = types
            .filter(type => type.isActive !== false)
            .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));
          
          setUploadTypes(activeTypes);
          
          // Set initial type if not set and types are available
          if (!uploadType && activeTypes.length > 0) {
            const firstType = activeTypes[0];
            setUploadType(firstType.typeName);
            setSelectedTypeConfig(firstType);
          }
        }
      } catch (error) {
        console.error("Failed to fetch upload types:", error);
        if (!cancelled) {
          toast.error("Unable to load upload types. Please try again later.");
          setUploadTypes([]);
        }
      } finally {
        if (!cancelled) setFetchingTypes(false);
      }
    };

    fetchUploadTypes();

    return () => {
      cancelled = true;
    };
  }, [token]);

  // Update selected type config when upload type changes
  useEffect(() => {
    if (uploadType && uploadTypes.length > 0) {
      const typeConfig = uploadTypes.find(type => type.typeName === uploadType);
      setSelectedTypeConfig(typeConfig || null);
      
      // Reset form when upload type changes
      const initialState = {
        uploadImage: null,
        brandName: "",
        brandId: "",
        campName: "",
        campId: "",
        noRxns: "",
        noOfUnits: "",
        allValue: "",
        noOfCamps: "",
        drName: "",
        speciality: "",
        mobNo: "",
        scCode: "",
        chemistName: "",
        rxnDuration: "",
        defaultRxnDuration: "",
        defaultFactor: "",
      };
      setValues(initialState);
      setSelectedBrand(null);
      setSelectedCamp(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }, [uploadType, uploadTypes]);

  useEffect(() => {
    let cancelled = false;

    const normalizeBrands = (rawList) => {
      if (!Array.isArray(rawList)) return [];

      return rawList
        .map((item) => {
          if (!item) return null;
          if (typeof item === "string") {
            return { id: item, name: item, defaultRxnDuration: "" };
          }

          if (typeof item === "object") {
            const id =
              item.id ?? item.brandCode ?? item.brandId ?? item.brandName;
            const label =
              item.brandName ?? item.name ?? item.displayName ?? id;
            const defaultRxnDuration =
              item.defaultRxnDuration ?? item.defaultFactor ?? "";
            const countType = item.countType ?? null;
            const unitFactor = item.unitFactor ?? null;
            const valueFactor = item.valueFactor ?? null;

            if (!id || !label) return null;
            return {
              id: String(id),
              name: String(label),
              defaultRxnDuration:
                defaultRxnDuration !== undefined && defaultRxnDuration !== null
                  ? String(defaultRxnDuration)
                  : "",
              countType: countType ? String(countType).toLowerCase() : null,
              unitFactor: unitFactor !== undefined && unitFactor !== null ? String(unitFactor) : null,
              valueFactor: valueFactor !== undefined && valueFactor !== null ? String(valueFactor) : null,
            };
          }

          return null;
        })
        .filter(Boolean);
    };

    const extractArray = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.brands)) return payload.brands;
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data) return extractArray(payload.data);
      return [];
    };

    const fetchBrands = async () => {
      if (!token) return;
      try {
        setFetchingBrands(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/brands`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalized = normalizeBrands(extractArray(data));
          setBrandOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch brands:", error);
        if (!cancelled) {
          toast.error("Unable to load brand list. Please try again later.");
          setBrandOptions([]);
        }
      } finally {
        if (!cancelled) setFetchingBrands(false);
      }
    };

    fetchBrands();

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    let cancelled = false;

    const normalizeCamps = (rawList) => {
      if (!Array.isArray(rawList)) return [];

      return rawList
        .map((item) => {
          if (!item) return null;
          if (typeof item === "string") {
            return { id: item, name: item, defaultFactor: "" };
          }

          if (typeof item === "object") {
            const id = item.id ?? item.campId ?? item.campName;
            const label = item.campName ?? item.name ?? item.displayName ?? id;
            const defaultFactor = item.defaultFactor ?? item.campDefaultFactor ?? "";

            if (!id || !label) return null;
            return {
              id: String(id),
              name: String(label),
              defaultFactor:
                defaultFactor !== undefined && defaultFactor !== null
                  ? String(defaultFactor)
                  : "",
            };
          }

          return null;
        })
        .filter(Boolean);
    };

    const extractArray = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (!payload || typeof payload !== "object") return [];
      if (Array.isArray(payload.camps)) return payload.camps;
      if (Array.isArray(payload.data)) return payload.data;
      if (payload.data) return extractArray(payload.data);
      return [];
    };

    const fetchCamps = async () => {
      if (!token || !selectedTypeConfig?.requiresCamp) return;
      try {
        setFetchingCamps(true);
        const { data } = await axios.get(`${BASE_URL}/api/mr/camps`, {
          headers: {
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });

        if (!cancelled) {
          const normalized = normalizeCamps(extractArray(data));
          setCampOptions(normalized);
        }
      } catch (error) {
        console.error("Failed to fetch camps:", error);
        if (!cancelled) {
          toast.error("Unable to load camp list. Please try again later.");
          setCampOptions([]);
        }
      } finally {
        if (!cancelled) setFetchingCamps(false);
      }
    };

    fetchCamps();

    return () => {
      cancelled = true;
    };
  }, [token, selectedTypeConfig]);

  const handleUploadTypeChange = (event) => {
    const newType = event.target.value;
    setUploadType(newType);
  };

  const handleChange = (event) => {
    const { name, value, files } = event.target;
    setValues((prev) => {
      if (name === "brandName") {
        const brand = brandOptions.find((option) => option.id === value);

        if (brand) {
          setSelectedBrand(brand);
          const updatedValues = {
            ...prev,
            brandName: brand.name,
            brandId: brand.id,
            defaultRxnDuration: brand.defaultRxnDuration,
          };
          
          // Reset POB-specific fields when brand changes (if type is pob)
          if (uploadType === "pob") {
            // Clear the field that shouldn't be used based on countType
            if (brand.countType === "unit") {
              updatedValues.allValue = ""; // Clear allValue when countType is unit
            } else if (brand.countType === "value") {
              updatedValues.noOfUnits = ""; // Clear noOfUnits when countType is value
            } else {
              // If countType is null, clear both (user can fill either)
              updatedValues.noOfUnits = "";
              updatedValues.allValue = "";
            }
          }
          
          return updatedValues;
        }

        setSelectedBrand(null);
        const resetValues = {
          ...prev,
          brandName: "",
          brandId: "",
          defaultRxnDuration: "",
        };
        
        // Reset POB-specific fields when brand is cleared
        if (uploadType === "pob") {
          resetValues.noOfUnits = "";
          resetValues.allValue = "";
        }
        
        return resetValues;
      }

      if (name === "campName") {
        const camp = campOptions.find((option) => option.id === value);

        if (camp) {
          setSelectedCamp(camp);
          return {
            ...prev,
            campName: camp.name,
            campId: camp.id,
            defaultFactor: camp.defaultFactor || "",
          };
        }

        setSelectedCamp(null);
        return {
          ...prev,
          campName: "",
          campId: "",
          defaultFactor: "",
        };
      }

      // Validate image file type for uploadImage
      if (name === "uploadImage" && files && files[0]) {
        const file = files[0];
        const fileName = file.name.toLowerCase();
        const fileType = file.type.toLowerCase();
        
        // Check if file is JPG or JPEG
        const isJpeg = fileType === "image/jpeg" || fileType === "image/jpg" || 
                      fileName.endsWith(".jpg") || fileName.endsWith(".jpeg");
        
        if (!isJpeg) {
          toast.error("Please upload only JPG or JPEG format images.");
          if (fileInputRef.current) {
            fileInputRef.current.value = "";
          }
          return prev;
        }
      }

      return {
        ...prev,
        [name]: files ? files[0] ?? null : value,
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!user?.id) {
      toast.error("Unable to determine your user ID.");
      return;
    }

    if (!values.uploadImage) {
      // const typeLabel = uploadType === "prescription" ? "prescription" : uploadType === "pob" ? "POB" : "Camp";
      // toast.error(`Please attach a ${typeLabel.toLowerCase()} image.`);
      toast.error("Please upload proof.");
      return;
    }

    // Validate image file type
    if (values.uploadImage) {
      const fileName = values.uploadImage.name.toLowerCase();
      const fileType = values.uploadImage.type.toLowerCase();
      
      const isJpeg = fileType === "image/jpeg" || fileType === "image/jpg" || 
                    fileName.endsWith(".jpg") || fileName.endsWith(".jpeg");
      
      if (!isJpeg) {
        toast.error("Please upload only JPG or JPEG format images.");
        return;
      }
    }

    // Type-specific validation based on type configuration
    if (selectedTypeConfig?.requiresBrand && !values.brandName) {
      toast.error("Please choose a brand.");
      return;
    }
    
    if (selectedTypeConfig?.requiresCamp && !values.campName) {
      toast.error("Please choose a camp.");
      return;
    }

    // Type-specific field validations (preserve existing logic for known types)
    if (uploadType === "prescription") {
      if (!values.noRxns) {
        toast.error("Please enter number of prescriptions.");
        return;
      }
    } else if (uploadType === "pob") {
      // Validate based on brand's countType
      if (selectedBrand?.countType === "unit") {
        if (!values.noOfUnits) {
          toast.error("Please enter number of units.");
          return;
        }
      } else if (selectedBrand?.countType === "value") {
        if (!values.allValue) {
          toast.error("Please enter all value.");
          return;
        }
      } else {
        // Fallback: require at least one of them
        if (!values.noOfUnits && !values.allValue) {
          toast.error("Please enter number of units or all value.");
          return;
        }
      }
    } else if (uploadType === "camp") {
      if (!values.noOfCamps) {
        toast.error("Please enter number of camps.");
        return;
      }
    }

    const formData = new FormData();
    formData.append("uploadImage", values.uploadImage);
    formData.append("type", uploadType);

    // Common fields
    formData.append("drName", values.drName || "");
    formData.append("speciality", values.speciality || "");
    formData.append("mobNo", values.mobNo || "");
    formData.append("scCode", values.scCode || "");

    // Brand fields (if type requires brand or if brand is selected)
    if (selectedTypeConfig?.requiresBrand && values.brandName) {
      formData.append("brandName", values.brandName);
      if (values.brandId) {
        formData.append("brandId", values.brandId);
      }
    }

    // Camp fields (if type requires camp or if camp is selected)
    if (selectedTypeConfig?.requiresCamp && values.campName) {
      formData.append("campName", values.campName);
      if (values.campId) {
        formData.append("campId", values.campId);
      }
    }

    // Type-specific fields (preserve existing logic for known types)
    if (uploadType === "prescription") {
      formData.append("noRxns", values.noRxns);
      if (values.rxnDuration) {
        formData.append("rxnDuration", values.rxnDuration);
      }
    } else if (uploadType === "pob") {
      if (values.noOfUnits) {
        formData.append("noOfUnits", values.noOfUnits);
      }
      if (values.allValue) {
        formData.append("allValue", values.allValue);
      }
      if (values.chemistName) {
        formData.append("chemistName", values.chemistName);
      }
      if (values.rxnDuration) {
        formData.append("rxnDuration", values.rxnDuration);
      }
    } else if (uploadType === "camp") {
      formData.append("noOfCamps", values.noOfCamps);
    }

    try {
      setSubmitting(true);

      const endpoint = `${BASE_URL}/api/mr/upload/${user.id}`;
      const typeLabel = selectedTypeConfig 
        ? selectedTypeConfig.typeName.charAt(0).toUpperCase() + selectedTypeConfig.typeName.slice(1)
        : "Upload";
      const successMessage = `${typeLabel} uploaded successfully.`;

      await axios.post(endpoint, formData, {
        headers: {
          Authorization: token ? `Bearer ${token}` : undefined,
          // Don't set Content-Type - let axios set it automatically with boundary for FormData
        },
      });

      toast.success(successMessage);

      // Reset form
      const initialState = {
        uploadImage: null,
        brandName: "",
        brandId: "",
        campName: "",
        campId: "",
        noRxns: "",
        noOfUnits: "",
        allValue: "",
        noOfCamps: "",
        drName: "",
        speciality: "",
        mobNo: "",
        scCode: "",
        chemistName: "",
        rxnDuration: "",
        defaultRxnDuration: "",
        defaultFactor: "",
      };
      setValues(initialState);

      setSelectedBrand(null);
      setSelectedCamp(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      console.error("Upload failed:", error);
      const typeLabel = selectedTypeConfig 
        ? selectedTypeConfig.typeName
        : "upload";
      const message =
        error?.response?.data?.message ?? `Failed to upload ${typeLabel.toLowerCase()}.`;
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const role = user?.role?.toLowerCase?.() ?? "";

  if (role === "flm") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-4 pb-20 text-slate-900">
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-5 shadow-sm backdrop-blur">
            <h1 className="text-xl font-semibold text-slate-800">
              Upload Prescription
            </h1>
            <p className="mt-3 text-sm text-slate-500">
              Uploading prescriptions is not available for FLM users. Visit the{" "}
              <Link to="/actions" className="text-primary underline">
                Actions
              </Link>{" "}
              page to review pending approvals.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Show loading state while fetching types
  if (fetchingTypes) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-4 pb-20 text-slate-900">
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-5 shadow-sm backdrop-blur">
            <h1 className="text-xl font-semibold text-slate-800">
              Loading Upload Types...
            </h1>
            <p className="mt-3 text-sm text-slate-500">
              Please wait while we load available upload types.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Show error state if no types are available
  if (!fetchingTypes && uploadTypes.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-4 pb-20 text-slate-900">
        <div className="max-w-4xl mx-auto">
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-4 py-5 shadow-sm backdrop-blur">
            <h1 className="text-xl font-semibold text-slate-800">
              No Upload Types Available
            </h1>
            <p className="mt-3 text-sm text-slate-500">
              There are no active upload types configured. Please contact your administrator.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Don't render form if no type is selected
  if (!selectedTypeConfig || !uploadType) {
    return null;
  }

  const getUploadTypeLabel = () => {
    if (selectedTypeConfig) {
      // Capitalize first letter of typeName
      return selectedTypeConfig.typeName.charAt(0).toUpperCase() + selectedTypeConfig.typeName.slice(1);
    }
    return "Upload";
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-100 p-2 pb-16 text-slate-900 font-sans">
      <div className="max-w-4xl mx-auto space-y-2">
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 px-2 py-2 shadow-sm backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base font-semibold tracking-wide text-slate-700 sm:text-lg capitalize">
              Upload {getUploadTypeLabel()}
            </h1>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-semibold tracking-wide text-slate-500 capitalize whitespace-nowrap">
                Type:
              </label>
              <select
                value={uploadType}
                onChange={handleUploadTypeChange}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] text-slate-700 shadow-sm focus:border-primary focus:outline-none"
                disabled={fetchingTypes || uploadTypes.length === 0}
              >
                {fetchingTypes ? (
                  <option value="">Loading types...</option>
                ) : uploadTypes.length === 0 ? (
                  <option value="">No types available</option>
                ) : (
                  uploadTypes.map((type) => (
                    <option key={type.id} value={type.typeName}>
                      {type.typeName.charAt(0).toUpperCase() + type.typeName.slice(1)}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:p-2.5"
        >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <label
              htmlFor="uploadImage"
              className="text-[11px] font-semibold tracking-wide text-slate-500 capitalize mb-1 block"
            >
              Upload Proof <span className="text-rose-500">*</span>
            </label>
            <div className="mt-0.5 relative">
              <label
                htmlFor="uploadImage"
                className="flex flex-col items-center justify-center w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-4 py-6 cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
              >
                <div className="flex flex-col items-center justify-center">
                  <svg
                    className="w-10 h-10 mb-2 text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                    />
                  </svg>
                  <p className="mb-1 text-sm font-semibold text-slate-700">
                    {values.uploadImage
                      ? values.uploadImage.name
                      : "Click to upload"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {values.uploadImage
                      ? "Click to change file"
                      : "JPG, JPEG up to 5MB"}
                  </p>
                </div>
                <input
                  id="uploadImage"
                  name="uploadImage"
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg"
                  onChange={handleChange}
                  className="hidden"
                />
              </label>
              {values.uploadImage && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setValues((prev) => ({ ...prev, uploadImage: null }));
                    if (fileInputRef.current) {
                      fileInputRef.current.value = "";
                    }
                  }}
                  className="absolute top-2 right-2 rounded-full bg-rose-500 text-white p-1 hover:bg-rose-600 transition-colors shadow-sm"
                  aria-label="Clear file"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2">
            <input
              type="text"
              name="drName"
              value={values.drName}
              onChange={handleChange}
              className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
              placeholder="Doctor Name*"
              required
            />
          </div>

          <div>
            <select
              name="speciality"
              value={values.speciality}
              onChange={handleChange}
              className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
            >
              <option value="">Select Speciality</option>
              {specialityOptions.map((option) => (
                <option key={option.key} value={option.value}>
                  {option.value}
                </option>
              ))}
            </select>
          </div>

          <div>
            <input
              type="tel"
              name="mobNo"
              value={values.mobNo}
              onChange={handleChange}
              className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
              placeholder="Mobile"
            />
          </div>

          <div>
            <input
              type="text"
              name="scCode"
              value={values.scCode}
              onChange={handleChange}
              className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
              placeholder="MCL*"
              required
            />
          </div>

          {/* POB: Chemist Name */}
          {uploadType === "pob" && (
            <div>
              <input
                type="text"
                name="chemistName"
                value={values.chemistName}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                placeholder="Chemist Name"
              />
            </div>
          )}

          {/* Brand Selection - shown when type requires brand */}
          {selectedTypeConfig?.requiresBrand && (
            <div>
              <select
                name="brandName"
                value={values.brandId}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                required
              >
                <option value="" disabled>
                  {fetchingBrands ? "Loading brands..." : "Select Brand*"}
                </option>
                {brandOptions.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Camp Selection - shown when type requires camp */}
          {selectedTypeConfig?.requiresCamp && (
            <div>
              <select
                name="campName"
                value={values.campId}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                required
              >
                <option value="" disabled>
                  {fetchingCamps ? "Loading camps..." : "Select Camp*"}
                </option>
                {campOptions.map((camp) => (
                  <option key={camp.id} value={camp.id}>
                    {camp.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Prescription: No. Rxns */}
          {uploadType === "prescription" && (
            <div>
              <input
                type="number"
                name="noRxns"
                value={values.noRxns}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                placeholder="No. Rxns*"
                min="1"
                required
              />
            </div>
          )}

          {/* POB: No. of Units (shown when countType is "unit" or null) */}
          {uploadType === "pob" && selectedBrand && selectedBrand.countType !== "value" && (
            <div>
              <input
                type="number"
                name="noOfUnits"
                value={values.noOfUnits}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                placeholder={
                  selectedBrand?.countType === "unit"
                    ? "No. of Units*"
                    : "No. of Units"
                }
                min="1"
                required={selectedBrand?.countType === "unit"}
              />
            </div>
          )}

          {/* POB: All Value (shown when countType is "value" or null) */}
          {uploadType === "pob" && selectedBrand && selectedBrand.countType !== "unit" && (
            <div>
              <input
                type="number"
                name="allValue"
                value={values.allValue}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                placeholder={
                  selectedBrand?.countType === "value"
                    ? "All Value*"
                    : "All Value"
                }
                min="1"
                required={selectedBrand?.countType === "value"}
              />
            </div>
          )}

          {/* Camp: No. of Camps */}
          {uploadType === "camp" && (
            <div>
              <input
                type="number"
                name="noOfCamps"
                value={values.noOfCamps}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                placeholder="No. of Camps*"
                min="1"
                required
              />
            </div>
          )}

          

          {/* Prescription and POB: Rxn Duration (Optional) */}
          {/* {(uploadType === "prescription" || uploadType === "pob") && (
            <div>
              <input
                type="number"
                name="rxnDuration"
                value={values.rxnDuration}
                onChange={handleChange}
                className="mt-0.5 block w-full rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-800 shadow-sm focus:border-primary focus:outline-none"
                placeholder="Rxn Duration (Optional)"
                min="1"
              />
            </div>
          )} */}

          {/* Default Factor Display - shown when type requires brand or camp */}
          {(selectedTypeConfig?.requiresBrand || selectedTypeConfig?.requiresCamp) && (
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50 px-2 py-1.5 text-sm text-slate-600">
                <span className="text-[11px] font-semibold text-slate-500 capitalize">
                  Default Factor
                </span>
                <span className="text-base font-semibold text-slate-900">
                  {values.defaultRxnDuration || values.defaultFactor || "—"}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="mt-2 flex justify-center">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-gradient-to-r from-sky-200 via-indigo-200 to-purple-200 text-slate-700 shadow-inner shadow-indigo-200 px-4 py-1.5 text-sm font-semibold text-primary shadow-sm transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
};

export default Upload;