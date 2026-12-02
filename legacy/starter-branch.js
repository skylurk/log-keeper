export const starterBranch = {
  id: 'main', name: 'Main office', checkout: true, forms: [{
    id: 'visitor', name: 'Visitor check-in', fields: [
      { id: 'name', name: 'Full name', type: 'text', required: true },
      { id: 'email', name: 'Email address', type: 'email', required: false },
      { id: 'purpose', name: 'Reason for visiting', type: 'textarea', required: true }
    ]
  }]
};
