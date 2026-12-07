/* Stable look IDs and curated name families for estate employees. */
(function(root){
"use strict";
const FAMILIES=[
 [["Thandiwe","Nomvula","Bongani","Ayanda","Siyabonga","Lerato"],["Dlamini","Mokoena","Khumalo","Mahlangu","Buthelezi","Radebe"]],
 [["Abena","Adwoa","Kwadwo","Nana","Akosua","Yaw"],["Owusu","Asante","Boateng","Agyeman","Appiah","Ofori"]],
 [["Bisi","Tunde","Kehinde","Bola","Damilola","Temitope"],["Adesina","Ajayi","Afolayan","Adekunle","Adeleke","Ogunleye"]],
 [["Zeinab","Sahar","Maha","Nour","Rami","Hassan"],["Darwish","Khalil","Hamdan","Azzam","Naji","Sabbagh"]],
 [["Maryam","Nasrin","Shirin","Navid","Arman","Nima"],["Karimi","Jafari","Rahimi","Rostami","Najafi","Hosseinzadeh"]],
 [["Ezgi","İpek","Selin","Barış","Deniz","Cem"],["Kaya","Yıldız","Aydın","Öztürk","Özcan","Uçar"]],
 [["Ishani","Kiran","Rohit","Arjun","Deepa","Neha"],["Kulkarni","Bhat","Reddy","Patel","Iyer","Acharya"]],
 [["Mahira","Sadia","Tanvir","Imran","Sameera","Aarif"],["Chowdhury","Siddiqui","Mahmood","Anwar","Habib","Aziz"]],
 [["Nabin","Sarita","Muna","Bikash","Rojina","Prakash"],["Shrestha","Thapa","Rai","Tamang","Poudel","Gurung"]],
 [["Yui","Nanami","Riku","Sora","Yuna","Haruto"],["Tanaka","Shimizu","Kobori","Hayashi","Fujita","Inoue"]],
 [["Ji-eun","Min-jun","Seo-yeon","Ha-neul","Do-yun","Su-jin"],["Choi","Jang","Han","Yoon","Kang","Shin"]],
 [["Jia","Yulan","Ming","Wei","Biyu","Zhen"],["Chen","Zhou","Lin","Liu","Guo","Huang"]],
 [["Khánh","Thảo","Minh","Phúc","Ánh","Hương"],["Nguyễn","Đặng","Lý","Phạm","Bùi","Đỗ"]],
 [["Mayari","Dalisay","Luningning","Paolo","Ramon","Tala"],["Reyes","Dizon","Aquino","Santos","Bautista","Manalo"]],
 [["Valentina","Luciana","Rocío","Esteban","Joaquín","Diego"],["Aguilar","Molina","Zamora","Contreras","Suárez","Valdés"]],
 [["Joana","Márcio","Iara","Tatiana","Tiago","Rafaela"],["Albuquerque","Ferreira","Monteiro","Machado","Duarte","Farias"]],
 [["Amélie","Clémence","Anaïs","Bastien","Lucien","Maëlle"],["Moreau","Renard","Dumont","Petit","Fontaine","Lefèvre"]],
 [["Ewa","Zofia","Alicja","Tomasz","Piotr","Jacek"],["Kowalska","Nowak","Wiśniewska","Wróbel","Mazur","Kaczmarek"]],
 [["Erik","Liv","Kari","Hedda","Mikkel","Ingrid"],["Nilsen","Haugen","Sundby","Moen","Iversen","Hansen"]],
 [["Ciara","Aisling","Orla","Cian","Eoin","Niamh"],["Ó Briain","Murphy","Kelly","Walsh","Murray","Doyle"]],
 [["Catalina","Ioana","Raluca","Radu","Andrei","Tudor"],["Ionescu","Stan","Dumitru","Marin","Tudorache","Barbu"]],
 [["Eleni","Daphne","Iris","Theo","Dimitri","Nikos"],["Nikolaidis","Stavrou","Leventis","Georgiou","Daskalakis","Kouris"]]
];
const names=Object.freeze(FAMILIES.flatMap(([given,family])=>given.map((name,i)=>name+" "+family[i])));
const combinations=Object.freeze(FAMILIES.flatMap(([given,family])=>given.flatMap(name=>family.map(surname=>name+" "+surname))));
const FALLBACKS=["maya","mateo","amina","hana"];
const looks=Object.freeze(Array.from({length:32},(_,i)=>Object.freeze({
 id:"estate-look-"+String(i+1).padStart(2,"0"),portraitIndex:i%16,worldFallback:FALLBACKS[i%4]
})));
/* Add entries only after both corresponding files are shipped. See ESTATE_ASSETS.md. */
const installed=Object.freeze({});
const api={names,combinations,looks,installed};
if(typeof module==="object"&&module.exports)module.exports=api;
root.SunpatchEmployeeIdentities=api;
})(typeof window==="undefined"?globalThis:window);
