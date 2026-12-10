// Positions on the FKF/KFS poster, measured on a 1400 x 942 reference canvas.
// Image coordinates are intentionally distinct from GPS coordinates.
export const destinations=[
 {id:'gate-k',name:'KFS Main Gate (K)',xy:[1267,735],detail:'Proposed field-survey start. Public bicycle entry here is unconfirmed.'},
 {id:'gate-a',name:'Limuru Gate (A)',xy:[577,659],detail:'Main Limuru Road entrance. Alternative meeting point for the café visit.'},
 {id:'cafe',name:'River Café',xy:[666,523],detail:'Destination in the Karura block. Check access at the gate.'},
 {id:'waterfall',name:'Waterfall',xy:[801,358],detail:'Destination only. No cycling approach is verified here.'},
 {id:'caves',name:'Mau-Mau Caves',xy:[869,397],detail:'Destination only. No cycling approach is verified here.'},
 {id:'gate-c',name:'Kiambu Road Gate (C)',xy:[1204,494],detail:'Access point for the Northern Bike Track.'},
] as const
export const trail={name:'Karura Northern Bike Track',distanceKm:12,gate:'gate-c',bike_allowed:'designated track',surface:null,difficulty:null,hazards:null,geometry:null} as const
export const route={name:'Karura Starter Loop – Main Gate to River Café',waypoints:['gate-k','cafe','gate-k'],segments:[],status:'field-survey draft',geometry:null} as const
