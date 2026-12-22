/** Class E Torn item imagery. Official item IDs and image URLs from https://wiki.torn.com/wiki/Cars. */
const cars=[
 [90,"Edomondo Localé"],[496,"Vita Bravo"],[501,"Stålhög 860"],[497,"Zaibatsu Macro"],
 [94,"Trident"],[499,"Papani Colé"],[498,"Çagoutte 10-6","Cagoutte"],[500,"Bedford Racer"],
 [494,"Limoen Saxon"],[495,"Nano Pioneer"]
];
const normalize=value=>String(value??"").normalize("NFKD").replace(/\p{M}/gu,"").trim().toLowerCase().replace(/\s+/g," ");
const catalog=new Map();
for(const [id,name,...aliases] of cars){const car=Object.freeze({id,name,image:"https://www.torn.com/images/items/"+id+"/large.png"});for(const alias of [name,...aliases])catalog.set(normalize(alias),car)}
export function carFor(name){return catalog.get(normalize(name))??null}
export function sameRegisteredCar(registered,observed,observedId){
 const expected=carFor(registered),actual=carFor(observed);
 if(expected&&Number.isSafeInteger(observedId)&&observedId>0)return expected.id===observedId;
 if(expected&&actual)return expected.id===actual.id;
 return normalize(registered)===normalize(observed);
}
