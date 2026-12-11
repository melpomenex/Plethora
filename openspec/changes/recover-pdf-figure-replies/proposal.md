## Why
One malformed annotation or extra formatting can hide a usable figure explanation and incorrectly suggest that the crop is at fault.

## What Changes
Retain a bounded structured summary independently of optional annotations, recognize a single fenced response, and distinguish response failures without another model call.

## Impact
Affects Explain PDF figure for cloud and local models. No change to consent, endpoints, or app settings.
