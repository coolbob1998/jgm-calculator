import {BuildingType} from "./Building";
import Chalet from "./Builds/Residence/Chalet";
import SteelStructureHouse from "./Builds/Residence/SteelStructureHouse";
import Bungalow from "./Builds/Residence/Bungalow";
import SmallApartment from "./Builds/Residence/SmallApartment";
import Residential from "./Builds/Residence/Residential";
import TalentApartment from "./Builds/Residence/TalentApartment";
import GardenHouse from "./Builds/Residence/GardenHouse";
import ChineseSmallBuilding from "./Builds/Residence/ChineseSmallBuilding";
import SkyVilla from "./Builds/Residence/SkyVilla";
import RevivalMansion from "./Builds/Residence/RevivalMansion";
import ConvenienceStore from "./Builds/Business/ConvenienceStore";
import School from "./Builds/Business/School";
import ClothingStore from "./Builds/Business/ClothingStore";
import HardwareStore from "./Builds/Business/HardwareStore";
import VegetableMarket from "./Builds/Business/VegetableMarket";
import BookCity from "./Builds/Business/BookCity";
import BusinessCenter from "./Builds/Business/BusinessCenter";
import GasStation from "./Builds/Business/GasStation";
import FolkFood from "./Builds/Business/FolkFood";
import MediaVoice from "./Builds/Business/MediaVoice";
import WoodFactory from "./Builds/Industrial/WoodFactory";
import PaperMill from "./Builds/Industrial/PaperMill";
import WaterPlant from "./Builds/Industrial/WaterPlant";
import PowerPlant from "./Builds/Industrial/PowerPlant";
import FoodFactory from "./Builds/Industrial/FoodFactory";
import SteelPlant from "./Builds/Industrial/SteelPlant";
import TextileMill from "./Builds/Industrial/TextileMill";
import PartsFactory from "./Builds/Industrial/PartsFactory";
import TencentMachinery from "./Builds/Industrial/TencentMachinery";
import PeoplesOil from "./Builds/Industrial/PeoplesOil";
import DreamApartment from "./Builds/Residence/DreamApartment";
import DreamExpress from "./Builds/Business/DreamExpress";
import SwimmingPool from "./Builds/Business/SwimmingPool";
import PowerfulCountryCoalIndustry from "./Builds/Industrial/PowerfulCountryCoalIndustry";

export function createBuildings() {
    return [
        {
            type:BuildingType.Residence,
            list:[
                new Chalet(),
                new SteelStructureHouse(),
                new Bungalow(),
                new SmallApartment(),
                new Residential(),
                new TalentApartment(),
                new GardenHouse(),
                new ChineseSmallBuilding(),
                new SkyVilla(),
                new RevivalMansion(),
                new DreamApartment()
            ]
        },
        {
            type: BuildingType.Business,
            list: [
                new ConvenienceStore(),
                new School(),
                new ClothingStore(),
                new HardwareStore(),
                new VegetableMarket(),
                new BookCity(),
                new BusinessCenter(),
                new GasStation(),
                new DreamExpress(),
                new FolkFood(),
                new MediaVoice(),
                new SwimmingPool()
            ]
        },
        {
            type:BuildingType.Industrial,
            list:[
                new WoodFactory(),
                new PaperMill(),
                new WaterPlant(),
                new PowerPlant(),
                new FoodFactory(),
                new SteelPlant(),
                new TextileMill(),
                new PartsFactory(),
                new TencentMachinery(),
                new PeoplesOil(),
                new PowerfulCountryCoalIndustry()
            ]
        }
    ];
}
