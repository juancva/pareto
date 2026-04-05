"use client";

import { Camera, Github, Globe, Linkedin, Twitter } from "lucide-react";
import { useState } from "react";

import { FileUpload, FileUploadTrigger } from "@/components/ui/file-upload";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ProfileFormData {
  name: string;
  email: string;
  username: string;
  avatar?: string;
  bio?: string;
  jobTitle?: string;
  company?: string;
  location?: string;
  website?: string;
  socialLinks?: {
    twitter?: string;
    linkedin?: string;
    github?: string;
  };
}

interface SettingsProfile2Props {
  defaultValues?: Partial<ProfileFormData>;
  onSave?: (data: ProfileFormData) => void;
  className?: string;
}

const SettingsProfile2 = ({
  defaultValues = {
    name: "Jordan Chen",
    email: "jordan.chen@email.com",
    username: "jordanchen",
    avatar: "https://deifkwefumgah.cloudfront.net/shadcnblocks/block/avatar/avatar3.jpg",
    bio: "Full-stack developer passionate about building products that make a difference. Open source contributor and occasional tech blogger.",
    jobTitle: "Senior Software Engineer",
    company: "Acme Inc",
    location: "Seattle, WA",
    website: "https://jordanchen.dev",
    socialLinks: {
      twitter: "jordanchen",
      linkedin: "jordanchen",
      github: "jordanchen",
    },
  },
  className,
}: SettingsProfile2Props) => {
  const [avatarFiles, setAvatarFiles] = useState<File[]>([]);

  const initials = defaultValues.name
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  const avatarPreview =
    avatarFiles.length > 0 ? URL.createObjectURL(avatarFiles[0]) : defaultValues.avatar;

  return (
    <Card className={cn("w-full max-w-2xl", className)}>
      <CardHeader>
        <CardTitle>Edit Profile</CardTitle>
        <CardDescription>Manage your public profile information</CardDescription>
      </CardHeader>
      <CardContent className="space-y-8">
        {/* Avatar Section */}
        <FileUpload
          value={avatarFiles}
          onValueChange={setAvatarFiles}
          accept="image/*"
          maxFiles={1}
          maxSize={2 * 1024 * 1024}
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            <div className="relative">
              <Avatar className="size-24">
                <AvatarImage
                  src={avatarPreview}
                  alt={defaultValues.name}
                  className="object-cover"
                />
                <AvatarFallback className="text-2xl font-semibold">{initials}</AvatarFallback>
              </Avatar>
              <FileUploadTrigger asChild>
                <Button
                  size="icon"
                  variant="secondary"
                  className="absolute -right-1 -bottom-1 size-8 rounded-full shadow-md"
                >
                  <Camera className="size-4" />
                </Button>
              </FileUploadTrigger>
            </div>
            <div className="space-y-1 text-center sm:text-left">
              <p className="text-sm font-medium">Profile Photo</p>
              <p className="text-muted-foreground text-xs">
                Click the camera icon to upload a new photo.
                <br />
                Recommended: Square image, at least 400x400px.
              </p>
            </div>
          </div>
        </FileUpload>

        <Separator />

        {/* Personal Information */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium">Personal Information</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" defaultValue={defaultValues.name} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <div className="flex">
                <span className="bg-muted text-muted-foreground inline-flex items-center rounded-l-md border border-r-0 px-3 text-sm">
                  @
                </span>
                <Input
                  id="username"
                  className="rounded-l-none"
                  defaultValue={defaultValues.username}
                />
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bio">Bio</Label>
            <Textarea
              id="bio"
              rows={3}
              defaultValue={defaultValues.bio}
              placeholder="Write a short bio about yourself"
            />
          </div>
        </div>

        <Separator />

        {/* Work Information */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium">Work</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="jobTitle">Job Title</Label>
              <Input id="jobTitle" defaultValue={defaultValues.jobTitle} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company">Company</Label>
              <Input id="company" defaultValue={defaultValues.company} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="location">Location</Label>
            <Input
              id="location"
              defaultValue={defaultValues.location}
              placeholder="City, Country"
            />
          </div>
        </div>

        <Separator />

        {/* Social Links */}
        <div className="space-y-4">
          <h3 className="text-sm font-medium">Social Links</h3>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Globe className="text-muted-foreground size-5 shrink-0" />
              <Input placeholder="https://yourwebsite.com" defaultValue={defaultValues.website} />
            </div>
            <div className="flex items-center gap-3">
              <Twitter className="text-muted-foreground size-5 shrink-0" />
              <div className="flex flex-1">
                <span className="bg-muted text-muted-foreground inline-flex items-center rounded-l-md border border-r-0 px-3 text-sm">
                  x.com/
                </span>
                <Input
                  className="rounded-l-none"
                  placeholder="username"
                  defaultValue={defaultValues.socialLinks?.twitter}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Linkedin className="text-muted-foreground size-5 shrink-0" />
              <div className="flex flex-1">
                <span className="bg-muted text-muted-foreground inline-flex items-center rounded-l-md border border-r-0 px-3 text-sm">
                  linkedin.com/in/
                </span>
                <Input
                  className="rounded-l-none"
                  placeholder="username"
                  defaultValue={defaultValues.socialLinks?.linkedin}
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Github className="text-muted-foreground size-5 shrink-0" />
              <div className="flex flex-1">
                <span className="bg-muted text-muted-foreground inline-flex items-center rounded-l-md border border-r-0 px-3 text-sm">
                  github.com/
                </span>
                <Input
                  className="rounded-l-none"
                  placeholder="username"
                  defaultValue={defaultValues.socialLinks?.github}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4">
          <Button variant="outline">Cancel</Button>
          <Button>Save Changes</Button>
        </div>
      </CardContent>
    </Card>
  );
};

export { SettingsProfile2 };
